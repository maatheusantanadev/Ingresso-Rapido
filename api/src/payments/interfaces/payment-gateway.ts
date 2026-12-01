import { OrderStatus } from '@prisma/client';

export interface CreatePixPaymentInput {
  orderId: string;
  amountCents: number;
  description: string;
  notifyUrl: string;
  buyer: { id: string; name: string; email: string; cpf: string };
}

export interface PaymentResult {
  tradeNo: string;
  /** Status já traduzido para o nosso domínio. */
  status: OrderStatus;
  /** Status cru do gateway, guardado para auditoria. */
  gatewayStatus: string;
  pixCode?: string;
  payUrl?: string;
}

export interface WebhookNotification {
  tradeNo: string;
  orderId: string;
  gatewayStatus: string;
}

/**
 * Contrato que qualquer gateway precisa cumprir.
 * O OrdersService só conhece esta classe; para adicionar a Juntos Se Faz,
 * basta criar outra implementação e registrar no PaymentsModule.
 */
export abstract class PaymentGateway {
  abstract readonly name: string;
  abstract createPixPayment(input: CreatePixPaymentInput): Promise<PaymentResult>;
  abstract getPayment(orderId: string): Promise<PaymentResult>;
  abstract verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): boolean;
  abstract parseWebhook(body: unknown): WebhookNotification;
}
