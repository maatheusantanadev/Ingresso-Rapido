import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OrdersService } from '../../orders/services/orders.service';
import { PaymentGateway } from '../../payments/interfaces/payment-gateway';
import { PrismaService } from '../../prisma/services/prisma.service';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: PaymentGateway,
    private readonly orders: OrdersService,
  ) {}

  async handle(body: unknown) {
    const notification = this.gateway.parseWebhook(body);
    const order = await this.prisma.order.findUnique({ where: { id: notification.orderId } });

    // 1) Registra o aviso. A chave única (gateway, trade_no, status) faz o mesmo aviso
    //    repetido cair no catch: respondemos "ok" sem processar de novo.
    try {
      await this.prisma.paymentEvent.create({
        data: {
          gateway: this.gateway.name,
          tradeNo: notification.tradeNo,
          tradeStatus: notification.gatewayStatus,
          orderId: order?.id,
          payload: body as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        this.logger.log(`Aviso repetido ignorado: ${notification.tradeNo} ${notification.gatewayStatus}`);
        return;
      }
      throw err;
    }

    if (!order) {
      this.logger.warn(`Aviso para pedido desconhecido: ${notification.orderId}`);
      return;
    }

    // 2) Não confia no corpo do aviso: reconsulta o status direto no gateway antes de mudar o pedido.
    await this.orders.syncWithGateway(order);
  }
}
