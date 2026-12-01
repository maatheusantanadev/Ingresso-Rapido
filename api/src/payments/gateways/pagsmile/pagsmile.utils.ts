import { OrderStatus } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';

/** Tradução dos status da Pagsmile para os status do nosso pedido. */
export function mapPagsmileStatus(tradeStatus: string): OrderStatus {
  switch (tradeStatus) {
    case 'SUCCESS':
      return 'PAID';
    case 'EXPIRED':
    case 'CANCEL':
      return 'EXPIRED';
    case 'REFUSED':
      return 'FAILED';
    case 'REFUNDED':
      return 'REFUNDED';
    default:
      // INITIAL, PROCESSING e afins: ainda aguardando o pagamento.
      return 'PENDING';
  }
}

/** Centavos (inteiro) → string "12.34" no formato que a Pagsmile espera. */
export function centsToAmount(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Data no formato "yyyy-MM-dd HH:mm:ss" (horário de Brasília). */
export function pagsmileTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
}

/**
 * Confere o header "Pagsmile-Signature: t=<timestamp>,v2=<hmac>".
 * O HMAC-SHA256 é calculado sobre o corpo CRU da requisição, com a SecretKey do painel.
 */
export function verifyPagsmileSignature(
  rawBody: Buffer,
  header: string | undefined,
  secret: string,
  toleranceSeconds = 300,
  now = Date.now(),
): boolean {
  if (!header) return false;

  let t: string | undefined;
  let v2: string | undefined;
  for (const part of header.split(',')) {
    const [key, ...rest] = part.trim().split('=');
    const value = rest.join('=');
    if (key === 't') t = value;
    if (key === 'v2') v2 = value;
  }
  if (!t || !v2) return false;

  const ts = Number(t);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > toleranceSeconds) return false;

  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(v2.toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}
