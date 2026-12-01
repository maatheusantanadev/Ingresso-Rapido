import { Global, Module } from '@nestjs/common';
import { PagsmileGateway } from './gateways/pagsmile/pagsmile.gateway';
import { PaymentGateway } from './interfaces/payment-gateway';

/**
 * Quem pede um PaymentGateway recebe a Pagsmile.
 * Trocar ou somar gateways é só mudar este provider.
 */
@Global()
@Module({
  providers: [{ provide: PaymentGateway, useClass: PagsmileGateway }],
  exports: [PaymentGateway],
})
export class PaymentsModule {}
