import { describe, expect, it } from 'vitest';
import { unlockReason } from './labels.ts';

describe('motivo de ganhar itens da loja', () => {
  it('nomeia a língua de cada curso nos quatro cursos', () => {
    expect(unlockReason({ type: 'culture', course: 'en' })).toBe('8 lições de inglês');
    expect(unlockReason({ type: 'culture', course: 'en-es' })).toBe('8 lições de inglês');
    expect(unlockReason({ type: 'culture', course: 'es-CO' })).toBe('8 lições de espanhol');
    expect(unlockReason({ type: 'culture', course: 'pt-BR' })).toBe('8 lições de português');

    expect(unlockReason({ type: 'unit', unitId: 'en-pre-a1-u01' })).toBe(
      'Primeira unidade de inglês',
    );
    expect(unlockReason({ type: 'unit', unitId: 'es-co-pre-a1-u01' })).toBe(
      'Primeira unidade de espanhol',
    );
    expect(unlockReason({ type: 'unit', unitId: 'en-es-pre-a1-u01' })).toBe(
      'Primeira unidade de inglês',
    );
    expect(unlockReason({ type: 'unit', unitId: 'pt-BR-pre-a1-u01' })).toBe(
      'Primeira unidade de português',
    );
  });
});
