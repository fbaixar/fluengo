import { describe, expect, it } from 'vitest';
import { sampleSteps } from './fixtures.ts';
import {
  answerRequestSchema,
  answerResponseSchema,
  answerSchema,
  apiErrorSchema,
  apiRoutes,
  codeRequestedResponseSchema,
  coursesQuerySchema,
  deviceHeader,
  expectedUserHeader,
  errorCodeSchema,
  lessonCompletedRequestSchema,
  lessonResponseSchema,
  loginRequestSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  placementAnswerResponseSchema,
  placementQuestionSchema,
  registrationConfirmSchema,
  registrationRequestSchema,
  reviewAnswerRequestSchema,
  reviewQueueResponseSchema,
  sessionResponseFor,
  verificationCodePolicy,
} from './index.ts';

const eventId = '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f';
const version = 'a'.repeat(64);
const occurredAt = '2026-12-27T12:00:00Z';
const user = { id: eventId, email: 'ana@example.com', role: 'user' };

describe('lição entregue ao aplicativo', () => {
  const lesson = {
    id: 'en-pre-a1-u01-l01',
    unitId: 'en-pre-a1-u01',
    order: 1,
    title: 'Oi',
    goal: 'Cumprimentar.',
    minutes: 4,
    review: 'draft',
    vocabulary: [],
    steps: Object.values(sampleSteps),
  };

  it('vai completa, com respostas, pistas, explicações e versão', () => {
    const response = { lesson, version };
    expect(lessonResponseSchema.parse(response)).toEqual(response);
    expect(apiRoutes.lesson.response).toBe(lessonResponseSchema);
    expect(lessonResponseSchema.safeParse({ lesson }).success).toBe(false);
    expect(lessonResponseSchema.safeParse({ lesson, version: 'v1' }).success).toBe(false);
  });

  it('exige a versão da lição nos eventos de progresso', () => {
    const completed = {
      eventId,
      lessonId: lesson.id,
      lessonVersion: version,
      occurredAt,
    };
    expect(lessonCompletedRequestSchema.parse(completed)).toEqual(completed);
    const answered = { ...completed, stepId: 's04', answer: { type: 'choose', optionId: 'a' } };
    expect(answerRequestSchema.parse(answered)).toEqual(answered);
    const without = { ...answered, lessonVersion: undefined };
    expect(answerRequestSchema.safeParse(without).success).toBe(false);
    expect(answerRequestSchema.safeParse({ ...answered, result: 'correct' }).success).toBe(false);
    expect(answerRequestSchema.safeParse({ ...answered, eventId: '1' }).success).toBe(false);
  });

  it.each(['correct', 'accent', 'incorrect', 'skipped'])(
    'devolve o resultado %s e o XP do servidor',
    (result) => {
      const response = { eventId, result, xpAwarded: 0 };
      expect(answerResponseSchema.parse(response)).toEqual(response);
    },
  );
});

describe('teste de nível', () => {
  const question = {
    questionId: 'q1',
    prompt: 'Como se diz olá?',
    options: sampleSteps.choose.options,
  };

  it('não leva a resposta ao cliente', () => {
    expect(placementQuestionSchema.parse(question)).toEqual(question);
    for (const leak of [{ answerId: 'a' }, { hint: 'x' }, { explain: 'x' }]) {
      expect(placementQuestionSchema.safeParse({ ...question, ...leak }).success).toBe(false);
    }
  });

  it('não diz se a resposta anterior estava certa', () => {
    const next = { done: false, number: 2, question };
    expect(placementAnswerResponseSchema.parse(next)).toEqual(next);
    expect(placementAnswerResponseSchema.safeParse({ ...next, correct: true }).success).toBe(false);
    expect(placementAnswerResponseSchema.safeParse({ ...next, number: 13 }).success).toBe(false);
  });

  it('aceita resultado A2 no teste de nível e recusa C2', () => {
    const done = { done: true, level: 'a2', suggestedLessonId: 'en-a2-u01-l01' };
    expect(placementAnswerResponseSchema.parse(done)).toEqual(done);
    expect(placementAnswerResponseSchema.safeParse({ ...done, level: 'c2' }).success).toBe(false);
  });
});

describe('resposta de fala e respostas vazias', () => {
  it.each([{ transcript: 'nice to meet you' }, { skipped: true }])('aceita %o', (speak) => {
    expect(answerSchema.safeParse({ type: 'speak', ...speak }).success).toBe(true);
  });

  it.each([
    {},
    { transcript: 'hello', skipped: true },
    { transcript: '' },
    { transcript: '   ' },
    { skipped: false },
  ])('recusa a fala ambígua %o', (speak) => {
    expect(answerSchema.safeParse({ type: 'speak', ...speak }).success).toBe(false);
  });

  it.each([
    { type: 'order', tokens: [] },
    { type: 'match', pairs: [] },
    { type: 'type', text: '  ' },
  ])('recusa resposta vazia %o', (answer) => {
    expect(answerSchema.safeParse(answer).success).toBe(false);
  });

  it('recusa revisão em branco', () => {
    const request = { eventId, itemId: 'i1', text: ' ', occurredAt };
    expect(reviewAnswerRequestSchema.safeParse(request).success).toBe(false);
  });
});

describe.each([
  ['cadastro', registrationRequestSchema, registrationConfirmSchema],
  ['recuperação de senha', passwordResetRequestSchema, passwordResetConfirmSchema],
] as const)('%s por código', (_name, requestSchema, confirmSchema) => {
  const requestId = 'r'.repeat(43);
  const confirm = {
    requestId,
    email: user.email,
    code: '012345',
    password: 'senha-longa',
    client: 'web',
  };

  it('pede só o e-mail e responde igual, sem usuário nem token', () => {
    expect(requestSchema.parse({ email: user.email })).toEqual({ email: user.email });
    expect(requestSchema.safeParse({ email: user.email, password: 'x' }).success).toBe(false);
    const answer = { expiresInSeconds: 900, requestId };
    expect(codeRequestedResponseSchema.parse(answer)).toEqual(answer);
    for (const leak of [{ user }, { token: 't' }, { exists: true }]) {
      expect(codeRequestedResponseSchema.safeParse({ ...answer, ...leak }).success).toBe(false);
    }
    expect(codeRequestedResponseSchema.safeParse({ ...answer, expiresInSeconds: 60 }).success).toBe(
      false,
    );
    expect(codeRequestedResponseSchema.safeParse({ expiresInSeconds: 900 }).success).toBe(false);
  });

  it('confirma com o pedido e o código de 6 dígitos', () => {
    expect(confirmSchema.parse(confirm)).toEqual(confirm);
    for (const id of [undefined, 'curto', 'r'.repeat(44)]) {
      expect(confirmSchema.safeParse({ ...confirm, requestId: id }).success).toBe(false);
    }
    for (const code of ['12345', '1234567', 'abcdef', undefined]) {
      expect(confirmSchema.safeParse({ ...confirm, code }).success).toBe(false);
    }
  });
});

describe('sessão', () => {
  it('prevê validade, tentativas e uso único do código', () => {
    expect(verificationCodePolicy).toEqual({
      digits: 6,
      ttlSeconds: 900,
      maxAttempts: 5,
      singleUse: true,
    });
  });

  it('só emite sessão no login e nas confirmações', () => {
    const issuing = Object.entries(apiRoutes)
      .filter(([, route]) => route.issuesSession)
      .map(([name]) => name);
    expect(issuing.sort()).toEqual(['confirmPasswordReset', 'confirmRegistration', 'login']);
    for (const name of ['requestRegistration', 'requestPasswordReset'] as const) {
      expect(apiRoutes[name].response).toBe(codeRequestedResponseSchema);
    }
  });

  it('na web a sessão vai no cookie, sem token no corpo', () => {
    expect(sessionResponseFor.web.parse({ user })).toEqual({ user });
    expect(sessionResponseFor.web.safeParse({ user, token: 't' }).success).toBe(false);
  });

  it('no Android a sessão vai como token, com o identificador do aparelho', () => {
    const android = { user, token: 't', deviceToken: 'd' };
    expect(sessionResponseFor.android.parse(android)).toEqual(android);
    expect(sessionResponseFor.android.safeParse({ user, token: 't' }).success).toBe(false);
    expect(sessionResponseFor.android.safeParse({ ...android, x: 1 }).success).toBe(false);
    expect(sessionResponseFor.web.safeParse({ user, deviceToken: 'd' }).success).toBe(false);
    expect(deviceHeader).toBe('x-fluengo-device');
  });

  it('descreve sair de todos os aparelhos', () => {
    expect(apiRoutes.logoutAll).toMatchObject({
      method: 'DELETE',
      path: '/sessions',
      request: null,
      response: null,
      issuesSession: false,
    });
  });

  it('não aceita papel enviado pelo cliente', () => {
    const login = { email: user.email, password: 'senha-longa', client: 'web' };
    expect(loginRequestSchema.safeParse({ ...login, role: 'admin' }).success).toBe(false);
  });
});

describe('contratos da API', () => {
  it('leva a resposta esperada no item de revisão, para corrigir sem conexão', () => {
    const item = {
      itemId: 'i1',
      vocabularyId: 'en-hello',
      target: 'hello',
      pt: 'olá',
      dueOn: '2026-12-27',
    };
    expect(reviewQueueResponseSchema.parse({ items: [item] })).toEqual({ items: [item] });
    const items = Array.from({ length: 21 }, () => item);
    expect(reviewQueueResponseSchema.safeParse({ items }).success).toBe(false);
  });

  it('filtra a lista de cursos pelo idioma de quem fala, opcionalmente', () => {
    expect(coursesQuerySchema.parse({})).toEqual({});
    expect(coursesQuerySchema.parse({ from: 'pt-BR' })).toEqual({ from: 'pt-BR' });
    expect(coursesQuerySchema.parse({ from: 'es-CO' })).toEqual({ from: 'es-CO' });
    expect(apiRoutes.courses.request).toBe(coursesQuerySchema);
    for (const from of ['', 'pt', 'PT-BR', 'es', 'en-GB', null]) {
      expect(coursesQuerySchema.safeParse({ from }).success).toBe(false);
    }
    expect(coursesQuerySchema.safeParse({ from: 'pt-BR', extra: 'x' }).success).toBe(false);
  });

  it('define o cabeçalho da conta esperada', () => {
    expect(expectedUserHeader).toBe('x-fluengo-expected-user');
  });
  it('mantém os códigos de erro estáveis', () => {
    expect(errorCodeSchema.options).toEqual([
      'VALIDATION_FAILED',
      'UNAUTHENTICATED',
      'INVALID_CREDENTIALS',
      'INVALID_CODE',
      'ORIGIN_NOT_ALLOWED',
      'FORBIDDEN',
      'NOT_FOUND',
      'EVENT_CONFLICT',
      'LESSON_CHANGED',
      'RATE_LIMITED',
      'INTERNAL_ERROR',
      'NOT_FOR_SALE',
      'ALREADY_OWNED',
      'STAGE_REQUIRED',
      'ACHIEVEMENT_REQUIRED',
      'INSUFFICIENT_SEEDS',
      'NOT_OWNED',
      'WRONG_CATEGORY',
      'NAME_REFUSED',
      'UNAVAILABLE',
      'ACCOUNT_CHANGED',
      'COMMUNITY_REQUIRED',
      'POST_REFUSED',
      'ACCOUNT_REQUIRED',
    ]);
    const error = { error: { code: 'NOT_FOUND', message: 'Lição não encontrada.' } };
    expect(apiErrorSchema.parse(error)).toEqual(error);
  });

  it('não repete rotas', () => {
    const keys = Object.values(apiRoutes).map((r) => `${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
