import { ConflictException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Event, Order, OrderStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PaymentGateway, PaymentResult } from '../../payments/interfaces/payment-gateway';
import { PrismaService } from '../../prisma/services/prisma.service';
import { CreateOrderDto } from '../dto/create-order.dto';

/** Intervalo mínimo entre consultas ao gateway para o mesmo pedido (evita martelar a API no polling). */
const SYNC_INTERVAL_MS = 5_000;

type OrderWithEvent = Order & { event: Event };

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  private readonly notifyUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: PaymentGateway,
    config: ConfigService,
  ) {
    this.notifyUrl = `${config.getOrThrow<string>('PUBLIC_API_URL').replace(/\/$/, '')}/webhooks/${this.gateway.name}`;
  }

  async create(userId: string, dto: CreateOrderDto) {
    // 1) Reserva os ingressos e cria o pedido numa transação só.
    //    O updateMany com "ticketsAvailable >= quantity" impede vender mais do que existe,
    //    mesmo com duas compras chegando ao mesmo tempo.
    const order = await this.prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: dto.eventId } });
      if (!event) throw new NotFoundException('Evento não encontrado');
      if (event.startsAt <= new Date()) throw new UnprocessableEntityException('Este evento já aconteceu');

      const reserved = await tx.event.updateMany({
        where: { id: event.id, ticketsAvailable: { gte: dto.quantity } },
        data: { ticketsAvailable: { decrement: dto.quantity } },
      });
      if (reserved.count === 0) throw new ConflictException('Não há ingressos suficientes para esta quantidade');

      return tx.order.create({
        data: {
          userId,
          eventId: event.id,
          quantity: dto.quantity,
          amountCents: event.priceCents * dto.quantity,
          buyerCpf: dto.cpf,
          gateway: this.gateway.name,
        },
        include: { event: true, user: true },
      });
    });

    // 2) Cria a cobrança Pix no gateway. Se falhar, devolve os ingressos ao estoque.
    let payment: PaymentResult;
    try {
      payment = await this.gateway.createPixPayment({
        orderId: order.id,
        amountCents: order.amountCents,
        description: `${order.quantity}x ${order.event.title}`,
        notifyUrl: this.notifyUrl,
        buyer: { id: userId, name: order.user.name, email: order.user.email, cpf: dto.cpf },
      });
    } catch (err) {
      await this.applyStatus(order.id, 'FAILED', 'CREATE_ERROR');
      throw err;
    }

    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        gatewayTradeNo: payment.tradeNo,
        gatewayStatus: payment.gatewayStatus,
        pixCode: payment.pixCode,
        payUrl: payment.payUrl,
      },
      include: { event: true },
    });
    return this.toView(updated);
  }

  async list(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((o) => this.toView(o));
  }

  async findOne(userId: string, id: string) {
    const found = await this.prisma.order.findFirst({ where: { id, userId }, include: { event: true } });
    // 404 também quando o pedido é de outra pessoa: não revela que ele existe.
    if (!found) throw new NotFoundException('Pedido não encontrado');
    let order: OrderWithEvent = found;

    // Plano B do webhook: se ainda está pendente, pergunta ao gateway (no máximo a cada 5s).
    if (order.status === 'PENDING' && order.gatewayTradeNo && Date.now() - order.updatedAt.getTime() > SYNC_INTERVAL_MS) {
      order = await this.syncWithGateway(order);
    }
    return this.toView(order);
  }

  /** Consulta o status real no gateway e aplica. Usado no polling e no webhook. */
  async syncWithGateway(order: Order): Promise<OrderWithEvent> {
    try {
      const result = await this.gateway.getPayment(order.id);
      await this.applyStatus(order.id, result.status, result.gatewayStatus);
    } catch (err) {
      this.logger.warn(`Não foi possível sincronizar o pedido ${order.id}: ${(err as Error).message}`);
      await this.prisma.order.update({ where: { id: order.id }, data: { updatedAt: new Date() } });
    }
    return this.prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { event: true } });
  }

  /**
   * Único lugar que muda o status de um pedido.
   * Só sai de PENDING uma vez (o "where status: PENDING" garante isso), então
   * webhook repetido ou polling simultâneo não pagam/estornam duas vezes.
   */
  async applyStatus(orderId: string, status: OrderStatus, gatewayStatus: string) {
    if (status === 'PENDING') {
      await this.prisma.order.update({ where: { id: orderId }, data: { gatewayStatus } });
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id: orderId, status: 'PENDING' },
        data: {
          status,
          gatewayStatus,
          ...(status === 'PAID' && { paidAt: new Date(), ticketCode: this.newTicketCode() }),
        },
      });
      if (changed.count === 0) return; // já estava finalizado

      if (status === 'FAILED' || status === 'EXPIRED') {
        const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
        await tx.event.update({
          where: { id: order.eventId },
          data: { ticketsAvailable: { increment: order.quantity } },
        });
      }
    });
  }

  private newTicketCode() {
    return `IR-${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  /** O que vai para o front: sem CPF completo e sem dados internos. */
  private toView(o: OrderWithEvent) {
    return {
      id: o.id,
      status: o.status,
      quantity: o.quantity,
      amountCents: o.amountCents,
      pixCode: o.status === 'PENDING' ? o.pixCode : null,
      payUrl: o.status === 'PENDING' ? o.payUrl : null,
      ticketCode: o.ticketCode,
      buyerCpf: `***.${o.buyerCpf.slice(3, 6)}.***-**`,
      gateway: o.gateway,
      paidAt: o.paidAt,
      createdAt: o.createdAt,
      event: { title: o.event.title, venue: o.event.venue, startsAt: o.event.startsAt },
    };
  }
}
