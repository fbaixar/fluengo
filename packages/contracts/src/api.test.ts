import { describe, expect, it } from 'vitest';
import { sampleSteps } from './fixtures.ts';
import {
  answerRequestSchema,
  answerResponseSchema,
  apiErrorSchema,
  apiRoutes,
  errorCodeSchema,
  publicStepSchema,
  registerRequestSchema,
  reviewQueueResponseSchema,
  sessionResponseSchema,
} from './index.ts';

const publicSteps = {
  choose: {
    id: 's04',
    type: 'choose',
    prompt: sampleSteps.choose.prompt,
    options: sampleSteps.choose.options,
  },
  listen: {
    id: 's05',
    type: 'listen',
    target: 'bye',
    prompt: 'O que você ouviu?',
    options: sampleSteps.listen.options,
  },
  order: { id: 's06', type: 'order', pt: 'Eu sou a Ana.', tokens: sampleSteps.order.tokens },
  type: { id: 's07', type: 'type', pt: 'olá' },
  match: {
    id: 's08',
    type: 'match',
    targets: ['bye', 'thanks', 'hello'],
    translations: ['olá', 'tchau', 'obrigado'],
  },
  speak: { id: 's09', type: 'speak', target: 'Nice to meet you', pt: 'Prazer' },
};

describe('lição pública', () => {
  it.each(Object.entries(publicSteps))('aceita a versão pública de %s', (_name, step) => {
    expect(publicStepSchema.parse(step)).toEqual(step);
  });

  it.each(['choose', 'listen', 'order', 'type', 'match', 'speak'] as const)(
    'rejeita o passo completo de %s, que tem a resposta',
    (name) => {
      expect(publicStepSchema.safeParse(sampleSteps[name]).success).toBe(false);
    },
  );

  it.each([
    ['choose', { answerId: 'a' }],
    ['listen', { answerId: 'b' }],
    ['order', { answers: [['I']] }],
    ['type', { accepted: ['hello'] }],
    ['match', { pairs: [] }],
    ['type', { explain: 'porque sim' }],
    ['type', { hint: 'cedo demais' }],
  ] as const)('não deixa %s levar %o', (name, leak) => {
    expect(publicStepSchema.safeParse({ ...publicSteps[name], ...leak }).success).toBe(false);
  });
});

const eventId = '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f';

describe('contratos da API', () => {
  it('aceita uma resposta com ID de evento', () => {
    const request = {
      eventId,
      lessonId: 'en-pre-a1-u01-l01',
      stepId: 's04',
      answer: { type: 'choose', optionId: 'a' },
      occurredAt: '2026-12-27T12:00:00Z',
    };
    expect(answerRequestSchema.parse(request)).toEqual(request);
    expect(answerRequestSchema.safeParse({ ...request, result: 'correct' }).success).toBe(false);
    expect(answerRequestSchema.safeParse({ ...request, eventId: '1' }).success).toBe(false);
  });

  it('dá só a pista quando cabe nova tentativa', () => {
    const retry = { eventId, result: 'retry', hint: 'Pense no cumprimento.' };
    expect(answerResponseSchema.parse(retry)).toEqual(retry);
    expect(answerResponseSchema.safeParse({ ...retry, solution: 'hello' }).success).toBe(false);
  });

  it.each(['correct', 'accent', 'incorrect'])('explica o resultado %s', (result) => {
    const response = { eventId, result, explain: 'É assim.', solution: 'hello', xpAwarded: 0 };
    expect(answerResponseSchema.parse(response)).toEqual(response);
  });

  it('não pede nome nem aceita papel no cadastro', () => {
    const account = { email: 'ana@example.com', password: 'senha-longa', client: 'web' };
    expect(registerRequestSchema.parse(account)).toEqual(account);
    expect(registerRequestSchema.safeParse({ ...account, role: 'admin' }).success).toBe(false);
    expect(registerRequestSchema.safeParse({ ...account, password: '123' }).success).toBe(false);
  });

  it('só devolve token junto do usuário', () => {
    const user = { id: eventId, email: 'ana@example.com', role: 'user' };
    expect(sessionResponseSchema.parse({ user, token: 't' }).token).toBe('t');
    expect(sessionResponseSchema.safeParse({ user, passwordHash: 'x' }).success).toBe(false);
  });

  it('limita a revisão a 20 itens', () => {
    const item = { itemId: 'i1', vocabularyId: 'en-hello', pt: 'olá', dueOn: '2026-12-27' };
    const items = Array.from({ length: 21 }, () => item);
    expect(reviewQueueResponseSchema.safeParse({ items }).success).toBe(false);
  });

  it('mantém os códigos de erro estáveis', () => {
    expect(errorCodeSchema.options).toEqual([
      'VALIDATION_FAILED',
      'UNAUTHENTICATED',
      'INVALID_CREDENTIALS',
      'REGISTRATION_FAILED',
      'INVALID_RESET_TOKEN',
      'ORIGIN_NOT_ALLOWED',
      'FORBIDDEN',
      'NOT_FOUND',
      'EVENT_CONFLICT',
      'RATE_LIMITED',
      'INTERNAL_ERROR',
    ]);
    const error = { error: { code: 'NOT_FOUND', message: 'Lição não encontrada.' } };
    expect(apiErrorSchema.parse(error)).toEqual(error);
  });

  it('não repete rotas', () => {
    const keys = Object.values(apiRoutes).map((r) => `${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
