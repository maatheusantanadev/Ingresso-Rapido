import { BadGatewayException, BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance, isAxiosError } from 'axios';
import {
  CreatePixPaymentInput,
  PaymentGateway,
  PaymentResult,
  WebhookNotification,
} from '../../interfaces/payment-gateway';
import { centsToAmount, mapPagsmileStatus, pagsmileTimestamp, verifyPagsmileSignature } from './pagsmile.utils';

interface PagsmileResponse {
  code: string;
  msg: string;
  sub_code?: string;
  sub_msg?: string;
  trade_no?: string;
  out_trade_no?: string;
  trade_status?: string;
  qr_code?: string;
  pay_url?: string;
}

const SUCCESS_CODE = '10000';

@Injectable()
export class PagsmileGateway extends PaymentGateway {
  readonly name = 'pagsmile';
  private readonly logger = new Logger(PagsmileGateway.name);
  private readonly http: AxiosInstance;
  private readonly appId: string;
  private readonly webhookSecret?: string;

  constructor(config: ConfigService) {
    super();
    this.appId = config.getOrThrow<string>('PAGSMILE_APP_ID');
    this.webhookSecret = config.get<string>('PAGSMILE_WEBHOOK_SECRET') || undefined;
    const securityKey = config.getOrThrow<string>('PAGSMILE_SECURITY_KEY');
    const basic = Buffer.from(`${this.appId}:${securityKey}`).toString('base64');

    this.http = axios.create({
      baseURL: config.getOrThrow<string>('PAGSMILE_BASE_URL'),
      timeout: 15_000,
      headers: { 'Content-Type': 'application/json; charset=UTF-8', Authorization: `Basic ${basic}` },
    });
  }

  async createPixPayment(input: CreatePixPaymentInput): Promise<PaymentResult> {
    const body = {
      app_id: this.appId,
      method: 'PIX',
      out_trade_no: input.orderId,
      notify_url: input.notifyUrl,
      timestamp: pagsmileTimestamp(),
      subject: input.description.slice(0, 128),
      order_amount: centsToAmount(input.amountCents),
      order_currency: 'BRL',
      buyer_id: input.buyer.id,
      customer: {
        name: input.buyer.name,
        email: input.buyer.email,
        identify: { type: 'CPF', number: input.buyer.cpf },
      },
    };

    const data = await this.post('/trade/pay', body);
    return {
      tradeNo: data.trade_no!,
      gatewayStatus: data.trade_status ?? 'PROCESSING',
      status: mapPagsmileStatus(data.trade_status ?? 'PROCESSING'),
      pixCode: data.qr_code,
      payUrl: data.pay_url,
    };
  }

  async getPayment(orderId: string): Promise<PaymentResult> {
    const data = await this.post('/trade/query', {
      app_id: this.appId,
      out_trade_no: orderId,
      timestamp: pagsmileTimestamp(),
    });
    return {
      tradeNo: data.trade_no!,
      gatewayStatus: data.trade_status!,
      status: mapPagsmileStatus(data.trade_status!),
    };
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): boolean {
    // Sem secret configurado (sandbox sem painel), a segurança fica por conta da
    // reconsulta no gateway feita pelo WebhooksService — nunca confiamos só no corpo do aviso.
    if (!this.webhookSecret) return true;
    const header = headers['pagsmile-signature'];
    return verifyPagsmileSignature(rawBody, Array.isArray(header) ? header[0] : header, this.webhookSecret);
  }

  parseWebhook(body: unknown): WebhookNotification {
    const b = body as Record<string, unknown>;
    if (typeof b?.trade_no !== 'string' || typeof b?.out_trade_no !== 'string' || typeof b?.trade_status !== 'string') {
      throw new BadRequestException('Notificação inválida');
    }
    return { tradeNo: b.trade_no, orderId: b.out_trade_no, gatewayStatus: b.trade_status };
  }

  private async post(path: string, body: object): Promise<PagsmileResponse> {
    try {
      const { data } = await this.http.post<PagsmileResponse>(path, body);
      if (data.code !== SUCCESS_CODE) {
        this.logger.warn(`Pagsmile recusou ${path}: ${data.code} ${data.sub_code ?? ''} ${data.sub_msg ?? data.msg}`);
        throw new BadGatewayException(`O gateway recusou a operação: ${data.sub_msg ?? data.msg}`);
      }
      return data;
    } catch (err) {
      if (err instanceof BadGatewayException) throw err;
      if (isAxiosError(err) && err.response?.data) {
        const d = err.response.data as PagsmileResponse;
        this.logger.warn(`Pagsmile ${path} HTTP ${err.response.status}: ${d.sub_code ?? ''} ${d.sub_msg ?? d.msg}`);
        throw new BadGatewayException(`O gateway recusou a operação: ${d.sub_msg ?? d.msg ?? 'erro desconhecido'}`);
      }
      this.logger.error(`Falha de comunicação com a Pagsmile em ${path}: ${(err as Error).message}`);
      throw new BadGatewayException('Não foi possível falar com o gateway de pagamento. Tente novamente.');
    }
  }
}
