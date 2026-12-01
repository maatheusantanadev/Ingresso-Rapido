import { Body, Controller, Headers, HttpCode, Post, RawBodyRequest, Req, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Request } from 'express';
import { PaymentGateway } from '../../payments/interfaces/payment-gateway';
import { WebhooksService } from '../services/webhooks.service';

@ApiExcludeController()
@SkipThrottle()
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly gateway: PaymentGateway,
    private readonly webhooks: WebhooksService,
  ) {}

  @Post('pagsmile')
  @HttpCode(200)
  async pagsmile(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string>,
    @Body() body: unknown,
  ) {
    if (!req.rawBody || !this.gateway.verifyWebhook(req.rawBody, headers)) {
      throw new UnauthorizedException('Assinatura inválida');
    }
    await this.webhooks.handle(body);
    // A Pagsmile considera entregue só com esta resposta; qualquer outra coisa gera nova tentativa.
    return { result: 'success' };
  }
}
