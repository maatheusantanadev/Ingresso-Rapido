import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsUUID, Max, Min } from 'class-validator';
import { IsCpf } from '../../common/validators/is-cpf.validator';

export const MAX_TICKETS_PER_ORDER = 10;

/**
 * Repare que não existe campo de preço: o valor é sempre calculado no servidor
 * a partir do evento. O cliente só diz O QUE quer comprar, nunca QUANTO custa.
 */
export class CreateOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'Evento inválido' })
  eventId: string;

  @ApiProperty({ minimum: 1, maximum: MAX_TICKETS_PER_ORDER, example: 2 })
  @IsInt({ message: 'Quantidade precisa ser um número inteiro' })
  @Min(1, { message: 'Compre pelo menos 1 ingresso' })
  @Max(MAX_TICKETS_PER_ORDER, { message: `Máximo de ${MAX_TICKETS_PER_ORDER} ingressos por pedido` })
  quantity: number;

  @ApiProperty({ example: '110.323.418-82', description: 'CPF do comprador (exigido pelo Pix)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value))
  @IsCpf()
  cpf: string;
}
