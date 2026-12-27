import { fluiNameSchema, ledgerEntrySchema, type LedgerEntry } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import { fluiState, rename } from './flui.ts';
import { fluiDisplayName, parseFluiName, suggestFluiName } from './name.ts';
import { recordStudy } from './progress.ts';

const accepted = (input: string) => {
  const result = parseFluiName(input);
  expect(result, input).toMatchObject({ ok: true });
  return result.ok ? result.name : '';
};
const reason = (input: string) => {
  const result = parseFluiName(input);
  return result.ok ? 'ok' : result.reason;
};

describe('nome do filhote', () => {
  it('guarda só a parte escolhida e mostra com o sufixo', () => {
    expect(fluiDisplayName(accepted('Carlos'))).toBe('Carlos-Flui');
    expect(fluiDisplayName(null)).toBe('Meu-Flui');
    expect(fluiDisplayName(undefined)).toBe('Meu-Flui');
  });

  it.each(['Carlos-Flui', 'carlos flui', 'Carlos  -  FLUI', 'carlos–flui', 'Carlos Flui Flui'])(
    'não duplica o sufixo em %s',
    (input) => {
      expect(fluiDisplayName(accepted(input))).toBe('Carlos-Flui');
    },
  );

  it('aceita acentos, ñ, espaço e hífen no meio, e normaliza', () => {
    expect(accepted('  joão   pedro ')).toBe('João pedro');
    expect(accepted('Ana-Luíza')).toBe('Ana-Luíza');
    expect(accepted('ñoño')).toBe('Ñoño');
    expect(accepted('McLovin')).toBe('McLovin');
    expect(accepted('Jose\u0301')).toBe('José');
    expect(accepted('Bia\u00a0Rosa')).toBe('Bia Rosa');
    expect(accepted('élida')).toBe('Élida');
  });

  it('exige de 2 a 12 caracteres visíveis', () => {
    expect(reason('')).toBe('length');
    expect(reason('A')).toBe('length');
    expect(accepted('Al')).toBe('Al');
    expect(accepted('Maximiliano!'.slice(0, 11) + 'a')).toHaveLength(12);
    expect(reason('Maximilianooo')).toBe('length');
    expect(reason('-Flui')).toBe('suffix');
    expect(accepted('Maximiliano-Flui')).toBe('Maximiliano');
  });

  it.each([
    'Ana2',
    'Ana 😀',
    'www.ana.com',
    'http://a',
    'Ana_Bia',
    'Ana--Bia',
    '-Ana',
    'Ana-',
    'An\u200ba',
    'Ana\ufeff',
    'Ana\u3164',
    'Ana\u202eaib',
    'Анна',
  ])('recusa caracteres não permitidos: %j', (input) => {
    expect(reason(input)).toBe('characters');
  });

  it.each([
    'puta',
    'Merda',
    'CARALHO',
    'fuck',
    'shit',
    'mierda',
    'pendejo',
    'Cabrón',
    'p-u-t-a',
    'Zé Bosta',
  ])('recusa com gentileza: %s', (input) => {
    const result = parseFluiName(input);
    expect(result).toMatchObject({ ok: false, reason: 'offensive' });
    expect(result.ok ? '' : result.message).toBe('Que tal outro nome para o seu filhote?');
  });

  it.each([
    'Cunha',
    'Cuca',
    'Dickson',
    'Penélope',
    'Sebastião',
    'Putnam',
    'Marcus',
    'Conor',
    'Shitara',
  ])('não bloqueia nome comum parecido: %s', (input) => {
    expect(accepted(input)).toBe(input);
  });

  it.each(['Flui', 'flui flui', 'Flui-Flui', 'FLUI', '-Flui', ' flui - flui '])(
    'pede um nome antes do sufixo: %j',
    (input) => {
      expect(parseFluiName(input)).toEqual({
        ok: false,
        reason: 'suffix',
        message: 'Escreva um nome antes do "-Flui".',
      });
      expect(suggestFluiName(input)).toBeNull();
      expect(fluiNameSchema.safeParse(input.trim()).success).toBe(false);
    },
  );

  it('recusar o sufixo sozinho mantém a exibição sem duplicar', () => {
    const born = recordStudy(
      [],
      {
        eventId: 'l',
        kind: 'lesson',
        course: 'en',
        lessonId: 'a',
        occurredAt: '2026-03-01T10:00:00Z',
      },
      { timeZone: 'UTC', units: [], items: [] },
    );
    if (!born.ok) throw new Error('lição recusada');
    const request = { eventId: 'n', name: 'flui flui', occurredAt: '2026-03-01T11:00:00Z' };
    expect(rename(born.ledger, request)).toEqual({ ok: false, reason: 'name' });
    expect(fluiState(born.ledger).displayName).toBe('Meu-Flui');
  });

  it.each([
    ['ßabcdefghijk', 'length'],
    ['ǰana', 'characters'],
    ['ẗana', 'characters'],
  ])('recusa sem lançar exceção quando a maiúscula muda o nome: %s', (input, expected) => {
    expect(reason(input)).toBe(expected);
  });

  it.each([
    'foder',
    'vai se foder',
    'filhodaputa',
    'putas',
    'vadia',
    'piroca',
    'coño',
    'pussy',
    'Hitler',
  ])('recusa também: %s', (input) => {
    expect(reason(input)).toBe('offensive');
  });

  it('sugere a partir do nome da conta sem escolher por ninguém', () => {
    expect(suggestFluiName('carlos alberto da silva')).toBe('Carlos');
    expect(suggestFluiName('x')).toBeNull();
    expect(suggestFluiName('user123')).toBeNull();
    expect(suggestFluiName('')).toBeNull();
  });

  it('o contrato só aceita a parte guardada', () => {
    expect(fluiNameSchema.parse('João pedro')).toBe('João pedro');
    expect(fluiNameSchema.safeParse('Ana2').success).toBe(false);
    expect(fluiNameSchema.safeParse('A').success).toBe(false);
  });

  it('é escolhido quando o ovo nasce, troca de graça e vale o pedido mais recente', () => {
    const request = (eventId: string, name: string, day: number) => ({
      eventId,
      name,
      occurredAt: `2026-03-0${day}T12:00:00Z`,
    });
    expect(rename([], request('n0', 'Ana', 1))).toEqual({ ok: false, reason: 'stage' });
    const lesson = recordStudy(
      [],
      {
        eventId: 'l',
        kind: 'lesson',
        course: 'en',
        lessonId: 'a',
        occurredAt: '2026-03-01T10:00:00Z',
      },
      { timeZone: 'UTC', units: [], items: [] },
    );
    const born: LedgerEntry[] = lesson.ok ? lesson.ledger : [];
    expect(fluiState(born).displayName).toBe('Meu-Flui');
    const first = rename(born, request('n1', 'carlos flui', 2));
    expect(first).toMatchObject({ ok: true });
    if (!first.ok) return;
    ledgerEntrySchema.parse(first.ledger.at(-1));
    expect(fluiState(first.ledger)).toMatchObject({ name: 'Carlos', displayName: 'Carlos-Flui' });
    const late = rename(first.ledger, request('n2', 'Bia', 1));
    expect(late.ok && fluiState(late.ledger).name).toBe('Carlos');
    expect(rename(born, request('n3', 'x', 2))).toEqual({ ok: false, reason: 'name' });
    expect(rename(first.ledger, request('n1', 'Outro', 3))).toMatchObject({ duplicate: true });
  });
});
