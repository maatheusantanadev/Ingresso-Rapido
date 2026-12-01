import { isValidCpf } from './is-cpf.validator';

describe('isValidCpf', () => {
  it('aceita CPF válido, com ou sem máscara', () => {
    expect(isValidCpf('11032341882')).toBe(true);
    expect(isValidCpf('110.323.418-82')).toBe(true);
  });

  it('recusa dígito verificador errado', () => {
    expect(isValidCpf('11032341883')).toBe(false);
  });

  it('recusa sequências repetidas e tamanho errado', () => {
    expect(isValidCpf('11111111111')).toBe(false);
    expect(isValidCpf('123')).toBe(false);
  });
});
