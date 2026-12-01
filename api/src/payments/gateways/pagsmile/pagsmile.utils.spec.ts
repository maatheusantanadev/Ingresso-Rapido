import { createHmac } from 'crypto';
import { centsToAmount, mapPagsmileStatus, pagsmileTimestamp, verifyPagsmileSignature } from './pagsmile.utils';

describe('pagsmile.utils', () => {
  describe('mapPagsmileStatus', () => {
    it.each([
      ['SUCCESS', 'PAID'],
      ['PROCESSING', 'PENDING'],
      ['INITIAL', 'PENDING'],
      ['EXPIRED', 'EXPIRED'],
      ['CANCEL', 'EXPIRED'],
      ['REFUSED', 'FAILED'],
      ['REFUNDED', 'REFUNDED'],
    ])('%s → %s', (input, expected) => {
      expect(mapPagsmileStatus(input)).toBe(expected);
    });
  });

  it('converte centavos para o formato do gateway', () => {
    expect(centsToAmount(3000)).toBe('30.00');
    expect(centsToAmount(4990)).toBe('49.90');
    expect(centsToAmount(1)).toBe('0.01');
  });

  it('gera timestamp no formato yyyy-MM-dd HH:mm:ss em horário de Brasília', () => {
    expect(pagsmileTimestamp(new Date('2026-01-01T15:04:05Z'))).toBe('2026-01-01 12:04:05');
  });

  describe('verifyPagsmileSignature', () => {
    const secret = 'segredo-de-teste';
    const body = Buffer.from('{"trade_no":"123","trade_status":"SUCCESS"}');
    const now = 1_700_000_000_000;
    const t = String(now / 1000);
    const sign = (b: Buffer) => createHmac('sha256', secret).update(b).digest('hex');

    it('aceita assinatura correta', () => {
      expect(verifyPagsmileSignature(body, `t=${t},v2=${sign(body)}`, secret, 300, now)).toBe(true);
    });

    it('recusa corpo adulterado', () => {
      const tampered = Buffer.from('{"trade_no":"123","trade_status":"REFUNDED"}');
      expect(verifyPagsmileSignature(tampered, `t=${t},v2=${sign(body)}`, secret, 300, now)).toBe(false);
    });

    it('recusa aviso antigo (fora da tolerância)', () => {
      const old = String(now / 1000 - 3600);
      expect(verifyPagsmileSignature(body, `t=${old},v2=${sign(body)}`, secret, 300, now)).toBe(false);
    });

    it('recusa header ausente ou malformado', () => {
      expect(verifyPagsmileSignature(body, undefined, secret)).toBe(false);
      expect(verifyPagsmileSignature(body, 'lixo', secret)).toBe(false);
    });
  });
});
