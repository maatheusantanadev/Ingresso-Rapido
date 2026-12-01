import { BadGatewayException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentGateway } from '../../payments/interfaces/payment-gateway';
import { PrismaService } from '../../prisma/services/prisma.service';
import { OrdersService } from './orders.service';

/** Prisma falso: o suficiente para testar as regras do serviço sem banco. */
function makePrismaMock() {
  const event = {
    id: 'evt-1',
    title: 'Show',
    venue: 'Praça',
    priceCents: 3000,
    ticketsAvailable: 10,
    startsAt: new Date(Date.now() + 86_400_000),
  };
  const orders = new Map<string, any>();

  const mock: any = {
    event: {
      findUnique: jest.fn(async () => event),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (event.ticketsAvailable < where.ticketsAvailable.gte) return { count: 0 };
        event.ticketsAvailable -= data.ticketsAvailable.decrement;
        return { count: 1 };
      }),
      update: jest.fn(async ({ data }: any) => {
        event.ticketsAvailable += data.ticketsAvailable.increment;
        return event;
      }),
    },
    order: {
      create: jest.fn(async ({ data }: any) => {
        const o = { id: 'ord-1', status: 'PENDING', ...data, createdAt: new Date(), updatedAt: new Date() };
        orders.set(o.id, o);
        return { ...o, event, user: { name: 'Maria', email: 'm@x.com' } };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        Object.assign(orders.get(where.id), data);
        return { ...orders.get(where.id), event };
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const o = orders.get(where.id);
        if (!o || o.status !== where.status) return { count: 0 };
        Object.assign(o, data);
        return { count: 1 };
      }),
      findUniqueOrThrow: jest.fn(async ({ where }: any) => ({ ...orders.get(where.id), event })),
    },
    $transaction: jest.fn(async (fn: any) => fn(mock)),
  };
  return { mock, event, orders };
}

function makeService(prisma: any, gateway: Partial<PaymentGateway>) {
  const config = { getOrThrow: () => 'http://localhost:3000' } as unknown as ConfigService;
  return new OrdersService(prisma as PrismaService, { name: 'pagsmile', ...gateway } as PaymentGateway, config);
}

describe('OrdersService', () => {
  const dto = { eventId: 'evt-1', quantity: 2, cpf: '11032341882' };

  it('calcula o valor no servidor e reserva os ingressos', async () => {
    const { mock, event } = makePrismaMock();
    const service = makeService(mock, {
      createPixPayment: jest.fn(async () => ({ tradeNo: 'T1', status: 'PENDING' as const, gatewayStatus: 'PROCESSING', pixCode: '000201...' })),
    });

    const order = await service.create('user-1', dto);

    expect(order.amountCents).toBe(6000);
    expect(order.pixCode).toBe('000201...');
    expect(event.ticketsAvailable).toBe(8);
  });

  it('não vende mais ingressos do que existem', async () => {
    const { mock } = makePrismaMock();
    const service = makeService(mock, { createPixPayment: jest.fn() });

    await expect(service.create('user-1', { ...dto, quantity: 11 })).rejects.toBeInstanceOf(ConflictException);
  });

  it('devolve os ingressos ao estoque se o gateway falhar', async () => {
    const { mock, event, orders } = makePrismaMock();
    const service = makeService(mock, {
      createPixPayment: jest.fn(async () => {
        throw new BadGatewayException('fora do ar');
      }),
    });

    await expect(service.create('user-1', dto)).rejects.toBeInstanceOf(BadGatewayException);
    expect(event.ticketsAvailable).toBe(10);
    expect(orders.get('ord-1').status).toBe('FAILED');
  });

  it('aplica o pagamento uma vez só, mesmo com avisos repetidos', async () => {
    const { mock, orders } = makePrismaMock();
    const service = makeService(mock, {
      createPixPayment: jest.fn(async () => ({ tradeNo: 'T1', status: 'PENDING' as const, gatewayStatus: 'PROCESSING' })),
    });
    await service.create('user-1', dto);

    await service.applyStatus('ord-1', 'PAID', 'SUCCESS');
    const firstTicket = orders.get('ord-1').ticketCode;
    await service.applyStatus('ord-1', 'PAID', 'SUCCESS');

    expect(orders.get('ord-1').status).toBe('PAID');
    expect(orders.get('ord-1').ticketCode).toBe(firstTicket);
  });

  it('pedido pago não volta para expirado', async () => {
    const { mock, orders, event } = makePrismaMock();
    const service = makeService(mock, {
      createPixPayment: jest.fn(async () => ({ tradeNo: 'T1', status: 'PENDING' as const, gatewayStatus: 'PROCESSING' })),
    });
    await service.create('user-1', dto);

    await service.applyStatus('ord-1', 'PAID', 'SUCCESS');
    await service.applyStatus('ord-1', 'EXPIRED', 'EXPIRED');

    expect(orders.get('ord-1').status).toBe('PAID');
    expect(event.ticketsAvailable).toBe(8);
  });
});
