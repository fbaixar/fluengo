import { describe, expect, it } from 'vitest';
import { localeForIp, localeInRanges, parseRanges } from './geo.ts';

// 1.0.0.0/24 (BR), 2.0.0.0/24 (país sem idioma atendido), 3.0.0.0/24 (CO).
const ranges = parseRanges('16777216,16777471,BR\n33554432,33554687,US\n50331648,50331903,CO\n');

describe('idioma pelo IP', () => {
  it('escolhe pelo país, inclusive nas pontas da faixa', () => {
    expect(localeInRanges(ranges, '1.0.0.0')).toBe('pt-BR');
    expect(localeInRanges(ranges, '1.0.0.255')).toBe('pt-BR');
    expect(localeInRanges(ranges, '::ffff:3.0.0.9')).toBe('es-CO');
  });

  it('não sugere fora das faixas, em outro país ou em IPv6', () => {
    for (const ip of ['1.0.1.0', '2.0.0.1', '127.0.0.1', '2001:db8::1', 'x'])
      expect(localeInRanges(ranges, ip), ip).toBeNull();
  });

  it('lê a lista instalada', () => {
    // 200.160.2.3 é do registro.br.
    expect(localeForIp('200.160.2.3')).toBe('pt-BR');
  });
});
