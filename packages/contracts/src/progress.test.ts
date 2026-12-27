import { describe, expect, it } from 'vitest';
import {
  apiRoutes,
  errorCodeSchema,
  storyCompletedRequestSchema,
  syncEnvelopeSchema,
  syncEventSchema,
  syncResponseSchema,
} from './index.ts';

const eventId = '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f';
const occurredAt = '2026-12-27T12:00:00Z';
const base = { eventId, occurredAt };

describe('lote de eventos sem conexão', () => {
  it.each([
    { kind: 'review', itemId: 'en-hello', text: 'hello' },
    { kind: 'story', course: 'en', storyId: 'cafe' },
    { kind: 'buy', itemId: 'mirtilos' },
    { kind: 'feed', itemId: 'mirtilos' },
    { kind: 'wear', category: 'chapeu', itemId: null },
    { kind: 'name', name: 'Pipo' },
  ])('leva também $kind', (event) => {
    expect(syncEventSchema.safeParse({ ...base, ...event }).success).toBe(true);
  });

  it('valida evento por evento: o envelope não recusa o lote por um deles', () => {
    const envelope = { guest: true, timeZone: 'America/Bogota', events: [{ lixo: 1 }, 7] };
    expect(syncEnvelopeSchema.safeParse(envelope).success).toBe(true);
    expect(syncEnvelopeSchema.safeParse({ events: Array(201).fill({}) }).success).toBe(false);
  });

  it('devolve recusa mesmo de evento sem identificador válido', () => {
    const results = [{ eventId: '', status: 'rejected', code: 'VALIDATION_FAILED' }];
    expect(syncResponseSchema.safeParse({ results }).success).toBe(true);
  });

  it('registra história sem depender do conteúdo dela', () => {
    const story = { ...base, course: 'es-CO', storyId: 'cafe' };
    expect(storyCompletedRequestSchema.parse(story)).toEqual(story);
  });
});

describe('rotas de progresso, loja e filhote', () => {
  it.each([
    ['completeStory', 'POST', '/progress/stories'],
    ['progressSummary', 'GET', '/progress/summary'],
    ['timeZone', 'PUT', '/progress/time-zone'],
    ['shop', 'GET', '/shop'],
    ['buy', 'POST', '/shop/purchases'],
    ['flui', 'GET', '/flui'],
    ['feed', 'POST', '/flui/feed'],
    ['wear', 'PUT', '/flui/wear'],
    ['fluiName', 'PUT', '/flui/name'],
  ] as const)('%s', (name, method, path) => {
    expect(apiRoutes[name]).toMatchObject({ method, path, issuesSession: false });
  });

  it('dá um código para cada recusa da loja', () => {
    for (const code of [
      'NOT_FOR_SALE',
      'ALREADY_OWNED',
      'STAGE_REQUIRED',
      'ACHIEVEMENT_REQUIRED',
      'INSUFFICIENT_SEEDS',
      'NOT_OWNED',
      'WRONG_CATEGORY',
      'NAME_REFUSED',
    ]) {
      expect(errorCodeSchema.options).toContain(code);
    }
  });
});
