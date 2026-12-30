import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  adminQueueResponseSchema,
  apiErrorSchema,
  type ErrorReportRequest,
} from '@fluengo/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { openDatabase } from './db/client.ts';
import { errorReports, postReports, posts, rateLimits, users } from './db/schema.ts';
import {
  createTestDatabase,
  startTestApp,
  type Reply,
  type RequestOptions,
  type TestApp,
  type TestDatabase,
} from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 30_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const course = 'en' as const;
const lessonId = catalog.course(course)!.body.units[0]!.lessons[0]!.id;
const published = catalog.lesson(lessonId)!.body;
const stepId = published.lesson.steps[0]!.id;
const oldVersion = 'a'.repeat(64);
const DAY = 86_400_000;

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp({ catalog });
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.reset();
});

function expectError(reply: Reply, status: number, code: string, fields?: string[]) {
  const error = apiErrorSchema.parse(reply.body).error;
  expect({ status: reply.status, code: error.code }).toEqual({ status, code });
  if (fields) expect(error.fields).toEqual(fields);
  return error;
}

const reportBody = (overrides: Partial<ErrorReportRequest> = {}): ErrorReportRequest => ({
  id: randomUUID(),
  course,
  lessonId,
  lessonVersion: published.version,
  stepId,
  kind: 'answer',
  note: 'A resposta parece trocada.',
  ...overrides,
});

async function adminSession(email = 'admin@example.com') {
  const registered = await t.register(email);
  const id = registered.body.user.id as string;
  await t.db.orm.update(users).set({ role: 'admin' }).where(eq(users.id, id));
  return { id, cookie: registered.cookie!, headers: { 'x-fluengo-expected-user': id } };
}

async function userSession(email = 'aluno@example.com') {
  const registered = await t.register(email);
  return { id: registered.body.user.id as string, cookie: registered.cookie! };
}

async function guestUsers(count: number) {
  const ids = Array.from({ length: count }, () => randomUUID());
  await t.db.orm.insert(users).values(ids.map((id) => ({ id })));
  return ids;
}

const dumpedErrors = async () => (await t.db.dump()).error_reports ?? [];

describe('aviso de erro', () => {
  it('vale sem conta, guarda o que importa e não guarda quem avisou', async () => {
    const body = reportBody();
    const reply = await t.request('POST', '/error-reports', { body });
    expect(reply.status).toBe(204);
    expect(reply.text).toBe('');
    expect(reply.headers.get('cache-control')).toBe('no-store');

    const error_reports = await dumpedErrors();
    expect(error_reports).toHaveLength(1);
    expect(Object.keys(error_reports[0]!).sort()).toEqual([
      'course',
      'created_at',
      'id',
      'kind',
      'lesson_id',
      'lesson_version',
      'note',
      'step_id',
    ]);
    expect(error_reports[0]).toMatchObject({
      id: body.id,
      course,
      lesson_id: lessonId,
      lesson_version: published.version,
      step_id: stepId,
      kind: 'answer',
      note: body.note,
    });
  });

  it('o mesmo id de novo responde 204 sem duplicar', async () => {
    const body = reportBody();
    expect((await t.request('POST', '/error-reports', { body })).status).toBe(204);
    expect((await t.request('POST', '/error-reports', { body })).status).toBe(204);
    const changed = { ...body, kind: 'other', note: 'tentativa de trocar' };
    expect((await t.request('POST', '/error-reports', { body: changed })).status).toBe(204);
    const error_reports = await dumpedErrors();
    expect(error_reports).toHaveLength(1);
    expect(error_reports[0]).toMatchObject({ kind: 'answer', note: body.note });
  });

  it('aceita aviso da lição inteira, sem passo e sem nota', async () => {
    const body = reportBody({ stepId: undefined, note: undefined, kind: 'audio' });
    expect((await t.request('POST', '/error-reports', { body })).status).toBe(204);
    const error_reports = await dumpedErrors();
    expect(error_reports[0]).toMatchObject({ step_id: null, note: null, kind: 'audio' });
  });

  it('aceita versão antiga da lição, mesmo com passo que já não existe', async () => {
    const body = reportBody({ lessonVersion: oldVersion, stepId: 's99' });
    expect((await t.request('POST', '/error-reports', { body })).status).toBe(204);
    const error_reports = await dumpedErrors();
    expect(error_reports[0]).toMatchObject({ lesson_version: oldVersion, step_id: 's99' });
  });

  it.each([
    ['id não é uuid', { id: 'nao-e-uuid' }],
    ['versão fora do formato', { lessonVersion: '123' }],
    ['curso desconhecido', { course: 'fr' }],
    ['passo longo demais', { stepId: 's'.repeat(81) }],
    ['tipo desconhecido', { kind: 'barulho' }],
    ['nota longa demais', { note: 'a'.repeat(501) }],
    ['campo a mais', { email: 'alguem@example.com' }],
  ])('recusa corpo inválido: %s', async (_, bad) => {
    const reply = await t.request('POST', '/error-reports', { body: { ...reportBody(), ...bad } });
    expectError(reply, 400, 'VALIDATION_FAILED');
    expect(await dumpedErrors()).toEqual([]);
  });

  it('recusa sem corpo com JSON quebrado e com campo obrigatório faltando', async () => {
    expectError(await t.request('POST', '/error-reports'), 400, 'VALIDATION_FAILED');
    expectError(await t.request('POST', '/error-reports', { raw: '{' }), 400, 'VALIDATION_FAILED');
    const withoutId: Partial<ErrorReportRequest> = reportBody();
    delete withoutId.id;
    expectError(
      await t.request('POST', '/error-reports', { body: withoutId }),
      400,
      'VALIDATION_FAILED',
    );
  });

  it('recusa lição fora do catálogo, curso que não é o dela e passo inexistente na versão publicada', async () => {
    expectError(
      await t.request('POST', '/error-reports', {
        body: reportBody({ lessonId: 'licao-que-nao-existe' }),
      }),
      404,
      'NOT_FOUND',
    );
    expectError(
      await t.request('POST', '/error-reports', {
        body: reportBody({ course: 'pt-BR' }),
      }),
      400,
      'VALIDATION_FAILED',
      ['course'],
    );
    expectError(
      await t.request('POST', '/error-reports', {
        body: reportBody({ stepId: 's99' }),
      }),
      400,
      'VALIDATION_FAILED',
      ['stepId'],
    );
    expect((await t.db.dump()).error_reports).toEqual([]);
  });

  it('confere a conta esperada sem exigir sessão e continua sem guardar quem avisou', async () => {
    const stale = { headers: { 'x-fluengo-expected-user': randomUUID() } };
    expectError(
      await t.request('POST', '/error-reports', { body: reportBody(), ...stale }),
      401,
      'UNAUTHENTICATED',
    );
    expect(
      (
        await t.request('POST', '/error-reports', {
          body: reportBody(),
          headers: { 'x-fluengo-expected-user': 'guest' },
        })
      ).status,
    ).toBe(204);

    const aluno = await userSession();
    expectError(
      await t.request('POST', '/error-reports', {
        body: reportBody(),
        ...stale,
        cookie: aluno.cookie,
      }),
      409,
      'ACCOUNT_CHANGED',
    );
    const own = { headers: { 'x-fluengo-expected-user': aluno.id } };
    expect(
      (
        await t.request('POST', '/error-reports', {
          body: reportBody(),
          ...own,
          cookie: aluno.cookie,
        })
      ).status,
    ).toBe(204);
    const error_reports = await dumpedErrors();
    expect(error_reports).toHaveLength(2);
    for (const row of error_reports) expect(JSON.stringify(row)).not.toContain(aluno.id);
  });

  it('limita por rede: 60 na hora, a próxima recebe 429 e volta na janela seguinte', async () => {
    for (let i = 0; i < 60; i++) {
      const reply = await t.request('POST', '/error-reports', { body: reportBody() });
      expect(reply.status).toBe(204);
    }
    const blocked = await t.request('POST', '/error-reports', { body: reportBody() });
    expectError(blocked, 429, 'RATE_LIMITED');
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(await dumpedErrors()).toHaveLength(60);
    t.advance(3600);
    expect((await t.request('POST', '/error-reports', { body: reportBody() })).status).toBe(204);
  });

  it('para em 200 avisos por rede em 24 horas', async () => {
    const sent = [];
    for (let i = 0; i < 4; i++) {
      for (let n = 0; n < 55; n++)
        sent.push((await t.request('POST', '/error-reports', { body: reportBody() })).status);
      t.advance(3601);
    }
    expect(sent.filter((status) => status === 204)).toHaveLength(200);
    expect(sent.slice(200).every((status) => status === 429)).toBe(true);
    t.advance(24 * 3600);
    expect((await t.request('POST', '/error-reports', { body: reportBody() })).status).toBe(204);
  });

  it('para em 2000 avisos no total em 24 horas', async () => {
    expect((await t.request('POST', '/error-reports', { body: reportBody() })).status).toBe(204);
    await t.db.orm
      .update(rateLimits)
      .set({ count: 2000 })
      .where(eq(rateLimits.key, 'error-report:everyone:day'));
    expectError(
      await t.request('POST', '/error-reports', { body: reportBody() }),
      429,
      'RATE_LIMITED',
    );
  });

  it('avisos com mais de 180 dias saem na limpeza', async () => {
    const base = Date.now();
    const oldId = randomUUID();
    const freshId = randomUUID();
    const row = (id: string, createdAt: Date) => ({
      id,
      course,
      lessonId,
      lessonVersion: published.version,
      stepId: null,
      kind: 'other' as const,
      note: null,
      createdAt,
    });
    await t.db.orm
      .insert(errorReports)
      .values([row(oldId, new Date(base - 181 * DAY)), row(freshId, new Date(base - 179 * DAY))]);
    await t.purge();
    const left = await t.db.orm.select({ id: errorReports.id }).from(errorReports);
    expect(left.map((item) => item.id)).toEqual([freshId]);
  });
});

describe('painel', () => {
  it('sem sessão é 401; sem papel admin é 403; a resposta de erro fala o idioma da pessoa', async () => {
    const aluno = await userSession();
    expectError(await t.request('GET', '/admin/queue'), 401, 'UNAUTHENTICATED');
    const spanish = await t.request('GET', '/admin/queue', {
      headers: { 'accept-language': 'es-CO' },
    });
    const error = expectError(spanish, 401, 'UNAUTHENTICATED');
    expect(error.message).toContain('Inicia sesión');
    expect(spanish.headers.get('content-language')).toBe('es-CO');
    expectError(await t.request('GET', '/admin/queue', { cookie: aluno.cookie }), 403, 'FORBIDDEN');
    expect(await dumpedErrors()).toEqual([]);
  });

  it('mostra a fila de erros do mais antigo para o mais novo, marcando lição mudada', async () => {
    const admin = await adminSession();
    const old = reportBody({
      lessonVersion: oldVersion,
      stepId: 's99',
      kind: 'translation',
      note: 'nota antiga',
    });
    const current = reportBody({
      stepId: undefined,
      kind: 'other',
      note: undefined,
    });
    expect((await t.request('POST', '/error-reports', { body: old })).status).toBe(204);
    t.advance(60);
    expect((await t.request('POST', '/error-reports', { body: current })).status).toBe(204);

    const reply = await t.request('GET', '/admin/queue', admin);
    expect(reply.status).toBe(200);
    expect(reply.headers.get('cache-control')).toBe('no-store');
    const queue = adminQueueResponseSchema.parse(reply.body);
    expect(queue.errors).toHaveLength(2);
    expect(queue.errors.map((item) => item.id)).toEqual([old.id, current.id]);
    expect(queue.errors[0]).toEqual({
      id: old.id,
      course,
      lessonId,
      stepId: 's99',
      kind: 'translation',
      note: 'nota antiga',
      createdAt: expect.any(String),
      outdated: true,
    });
    expect(queue.errors[1]).toEqual({
      id: current.id,
      course,
      lessonId,
      stepId: null,
      kind: 'other',
      note: null,
      createdAt: expect.any(String),
      outdated: false,
    });
    expect(Date.parse(queue.errors[1]!.createdAt)).toBeGreaterThan(
      Date.parse(queue.errors[0]!.createdAt),
    );
    expect(reply.text).not.toContain('lessonVersion');
    expect(reply.text).not.toContain('lesson_version');
  });

  it('fila traz no máximo 200 de cada, os mais antigos primeiro', async () => {
    const admin = await adminSession();
    const [authorId, reporterId] = await guestUsers(2);
    const base = Date.now();
    const errorRows = Array.from({ length: 205 }, (_, i) => ({
      id: randomUUID(),
      course,
      lessonId,
      lessonVersion: published.version,
      stepId: null,
      kind: 'other' as const,
      note: null,
      createdAt: new Date(base - (205 - i) * 60_000),
    }));
    const postRows = Array.from({ length: 205 }, (_, i) => ({
      id: randomUUID(),
      userId: authorId!,
      questionId: null,
      course,
      lessonId,
      body: `mensagem ${i}`,
      createdAt: new Date(base - (205 - i) * 60_000),
      helpedAt: null,
      hiddenAt: null,
      reviewedAt: null,
    }));
    await t.db.orm.insert(errorReports).values(errorRows);
    await t.db.orm.insert(posts).values(postRows);
    await t.db.orm.insert(postReports).values(
      postRows.map((post, i) => ({
        postId: post.id,
        userId: reporterId!,
        reason: i % 2 === 0 ? ('spam' as const) : ('wrong' as const),
        createdAt: post.createdAt,
      })),
    );

    const reply = await t.request('GET', '/admin/queue', admin);
    expect(reply.status).toBe(200);
    const queue = adminQueueResponseSchema.parse(reply.body);
    expect(queue.errors.map((item) => item.id)).toEqual(errorRows.slice(0, 200).map((r) => r.id));
    expect(queue.posts.map((item) => item.id)).toEqual(postRows.slice(0, 200).map((r) => r.id));
  });

  it('mostra mensagens denunciadas, escondidas ou não, sem as já mantidas e sem as sem denúncia', async () => {
    const admin = await adminSession();
    const [authorId, reporterA, reporterB] = await guestUsers(3);
    const t0 = new Date(Date.now() - 3 * DAY);
    const hiddenId = randomUUID();
    const openId = randomUUID();
    const keptId = randomUUID();
    const plainId = randomUUID();
    const post = (id: string, body: string, minutes: number, extra: object = {}) => ({
      id,
      userId: authorId!,
      questionId: null,
      course,
      lessonId,
      body,
      createdAt: new Date(t0.getTime() + minutes * 60_000),
      helpedAt: null,
      hiddenAt: null,
      reviewedAt: null,
      ...extra,
    });
    await t.db.orm
      .insert(posts)
      .values([
        post(hiddenId, 'mensagem escondida', 1, { hiddenAt: new Date() }),
        post(openId, 'mensagem denunciada', 2),
        post(keptId, 'mensagem mantida', 3, { reviewedAt: new Date() }),
        post(plainId, 'mensagem solta', 4),
      ]);
    await t.db.orm.insert(postReports).values([
      {
        postId: hiddenId,
        userId: reporterA!,
        reason: 'spam',
        createdAt: new Date(t0.getTime() + 10),
      },
      {
        postId: hiddenId,
        userId: reporterB!,
        reason: 'offensive',
        createdAt: new Date(t0.getTime() + 20),
      },
      {
        postId: openId,
        userId: reporterA!,
        reason: 'wrong',
        createdAt: new Date(t0.getTime() + 30),
      },
    ]);

    const reply = await t.request('GET', '/admin/queue', admin);
    expect(reply.status).toBe(200);
    const queue = adminQueueResponseSchema.parse(reply.body);
    expect(queue.posts).toEqual([
      {
        id: hiddenId,
        lessonId,
        text: 'mensagem escondida',
        createdAt: new Date(t0.getTime() + 60_000).toISOString(),
        hidden: true,
        reasons: ['spam', 'offensive'],
      },
      {
        id: openId,
        lessonId,
        text: 'mensagem denunciada',
        createdAt: new Date(t0.getTime() + 2 * 60_000).toISOString(),
        hidden: false,
        reasons: ['wrong'],
      },
    ]);
    expect(reply.text).not.toContain(keptId);
    expect(reply.text).not.toContain(plainId);
  });

  it('escrever exige papel admin, conta esperada e id válido', async () => {
    const admin = await adminSession();
    const aluno = await userSession();
    const [authorId, reporterId] = await guestUsers(2);
    const postId = randomUUID();
    const createdAt = new Date();
    const keep = { action: 'keep', createdAt: createdAt.toISOString() };
    await t.db.orm.insert(posts).values({
      id: postId,
      userId: authorId!,
      questionId: null,
      course,
      lessonId,
      body: 'mensagem',
      createdAt,
      helpedAt: null,
      hiddenAt: new Date(),
      reviewedAt: null,
    });
    await t.db.orm.insert(postReports).values({
      postId,
      userId: reporterId!,
      reason: 'spam',
      createdAt: new Date(),
    });
    const errorId = randomUUID();
    await t.db.orm.insert(errorReports).values({
      id: errorId,
      course,
      lessonId,
      lessonVersion: published.version,
      stepId: null,
      kind: 'other',
      note: null,
      createdAt: new Date(),
    });
    const close = (id: string, init: RequestOptions = {}) =>
      t.request('DELETE', `/admin/errors/${id}`, init);
    const moderate = (id: string, body: unknown, init: RequestOptions = {}) =>
      t.request('POST', `/admin/posts/${id}`, { ...init, body });

    expectError(await close(errorId), 401, 'UNAUTHENTICATED');
    expectError(await close(errorId, { cookie: aluno.cookie }), 403, 'FORBIDDEN');
    const stale = { cookie: admin.cookie, headers: { 'x-fluengo-expected-user': randomUUID() } };
    expectError(await close(errorId, stale), 409, 'ACCOUNT_CHANGED');
    expectError(
      await close(errorId, {
        cookie: admin.cookie,
        headers: { 'x-fluengo-expected-user': 'guest' },
      }),
      409,
      'ACCOUNT_CHANGED',
    );
    expectError(await close('nao-e-uuid', admin), 400, 'VALIDATION_FAILED', ['errorId']);
    expectError(await close(randomUUID(), admin), 404, 'NOT_FOUND');

    expectError(await moderate(postId, keep), 401, 'UNAUTHENTICATED');
    expectError(await moderate(postId, keep, { cookie: aluno.cookie }), 403, 'FORBIDDEN');
    expectError(await moderate(postId, keep, stale), 409, 'ACCOUNT_CHANGED');
    expectError(await moderate('nao-e-uuid', keep, admin), 400, 'VALIDATION_FAILED', ['postId']);
    expectError(await moderate(randomUUID(), keep, admin), 404, 'NOT_FOUND');
    for (const body of [
      { ...keep, action: 'delete' },
      { ...keep, extra: true },
      { action: 'keep' },
      {},
      undefined,
    ]) {
      expectError(await moderate(postId, body, admin), 400, 'VALIDATION_FAILED');
    }
    // A mensagem lida foi apagada e o id voltou com outro texto: a decisão não vale para ela.
    const old = new Date(createdAt.getTime() - 1000).toISOString();
    for (const action of ['keep', 'remove']) {
      expectError(await moderate(postId, { action, createdAt: old }, admin), 404, 'NOT_FOUND');
    }
    // Nada foi fechado, mantido nem apagado pelas recusas.
    expect(await t.db.orm.select().from(errorReports)).toHaveLength(1);
    expect(await t.db.orm.select().from(posts)).toHaveLength(1);
    expect(await t.db.orm.select().from(postReports)).toHaveLength(1);

    const closed = await close(errorId, admin);
    expect(closed.status).toBe(204);
    expect(closed.text).toBe('');
    expect(closed.headers.get('cache-control')).toBe('no-store');
    expect(await t.db.orm.select().from(errorReports)).toEqual([]);
    expectError(await close(errorId, admin), 404, 'NOT_FOUND');
  });

  it('só decide sobre denunciada ou escondida; escondida sem denúncias continua na fila', async () => {
    const admin = await adminSession();
    const [authorId] = await guestUsers(1);
    const createdAt = new Date(Date.now() - 60_000);
    const base = { userId: authorId!, questionId: null, course, lessonId, createdAt };
    const plainId = randomUUID();
    const orphanId = randomUUID();
    await t.db.orm.insert(posts).values([
      { ...base, id: plainId, body: 'nunca denunciada' },
      { ...base, id: orphanId, body: 'quem denunciou saiu', hiddenAt: new Date() },
    ]);
    const moderate = (id: string, action: string) =>
      t.request('POST', `/admin/posts/${id}`, {
        ...admin,
        body: { action, createdAt: createdAt.toISOString() },
      });
    const queued = async () =>
      adminQueueResponseSchema.parse((await t.request('GET', '/admin/queue', admin)).body).posts;

    for (const action of ['keep', 'remove']) {
      expectError(await moderate(plainId, action), 404, 'NOT_FOUND');
    }
    const [plain] = await t.db.orm.select().from(posts).where(eq(posts.id, plainId));
    expect(plain?.reviewedAt).toBeNull();

    expect(await queued()).toMatchObject([{ id: orphanId, hidden: true, reasons: [] }]);
    expect((await moderate(orphanId, 'keep')).status).toBe(204);
    expect(await queued()).toEqual([]);
  });

  it('manter tira a escondida, grava a revisão e apaga as denúncias', async () => {
    const admin = await adminSession();
    const [authorId, reporterA, reporterB] = await guestUsers(3);
    const keptId = randomUUID();
    const otherId = randomUUID();
    const createdAt = new Date(Date.now() - 60_000);
    await t.db.orm.insert(posts).values([
      {
        id: keptId,
        userId: authorId!,
        questionId: null,
        course,
        lessonId,
        body: 'mensagem <b>segura</b>',
        createdAt,
        helpedAt: null,
        hiddenAt: new Date(),
        reviewedAt: null,
      },
      {
        id: otherId,
        userId: authorId!,
        questionId: null,
        course,
        lessonId,
        body: 'outra mensagem',
        createdAt: new Date(),
        helpedAt: null,
        hiddenAt: null,
        reviewedAt: null,
      },
    ]);
    await t.db.orm.insert(postReports).values([
      { postId: keptId, userId: reporterA!, reason: 'spam', createdAt: new Date() },
      { postId: keptId, userId: reporterB!, reason: 'other', createdAt: new Date() },
      { postId: otherId, userId: reporterA!, reason: 'wrong', createdAt: new Date() },
    ]);

    const reply = await t.request('POST', `/admin/posts/${keptId}`, {
      ...admin,
      body: { action: 'keep', createdAt: createdAt.toISOString() },
    });
    expect(reply.status).toBe(204);
    expect(reply.text).toBe('');
    expect(reply.headers.get('cache-control')).toBe('no-store');

    const [kept] = await t.db.orm.select().from(posts).where(eq(posts.id, keptId));
    expect(kept?.body).toBe('mensagem <b>segura</b>');
    expect(kept?.hiddenAt).toBeNull();
    expect(kept?.reviewedAt).toBeInstanceOf(Date);
    const reportsLeft = await t.db.orm.select().from(postReports);
    expect(reportsLeft.map((row) => row.postId)).toEqual([otherId]);

    const queue = adminQueueResponseSchema.parse(
      (await t.request('GET', '/admin/queue', admin)).body,
    );
    expect(queue.posts.map((item) => item.id)).toEqual([otherId]);
  });

  it('remover apaga a mensagem, as denúncias e as respostas dela', async () => {
    const admin = await adminSession();
    const [authorId, reporterId] = await guestUsers(2);
    const questionId = randomUUID();
    const answerId = randomUUID();
    const otherId = randomUUID();
    const base = {
      userId: authorId!,
      course,
      lessonId,
      createdAt: new Date(),
      helpedAt: null,
      hiddenAt: null,
      reviewedAt: null,
    };
    await t.db.orm.insert(posts).values([
      { ...base, id: questionId, questionId: null, body: 'pergunta' },
      { ...base, id: answerId, questionId, body: 'resposta' },
      { ...base, id: otherId, questionId: null, body: 'outra' },
    ]);
    await t.db.orm.insert(postReports).values([
      { postId: questionId, userId: reporterId!, reason: 'offensive', createdAt: new Date() },
      { postId: answerId, userId: reporterId!, reason: 'spam', createdAt: new Date() },
    ]);

    const reply = await t.request('POST', `/admin/posts/${questionId}`, {
      ...admin,
      body: { action: 'remove', createdAt: base.createdAt.toISOString() },
    });
    expect(reply.status).toBe(204);
    expect(reply.text).toBe('');
    const remaining = await t.db.orm.select({ id: posts.id }).from(posts);
    expect(remaining.map((row) => row.id)).toEqual([otherId]);
    expect(await t.db.orm.select().from(postReports)).toEqual([]);
    expectError(
      await t.request('POST', `/admin/posts/${questionId}`, {
        ...admin,
        body: { action: 'remove', createdAt: base.createdAt.toISOString() },
      }),
      404,
      'NOT_FOUND',
    );
  });
});

describe('papel admin pelo terminal', () => {
  it('dá e tira o papel de uma conta existente sem imprimir o e-mail', async () => {
    const email = 'pessoa@example.com';
    const missingEmail = 'ninguem@example.com';
    const script = join(import.meta.dirname, 'reports/admin-cli.ts');
    let env: NodeJS.ProcessEnv;
    let dataDir: string | undefined;
    let database: TestDatabase | undefined;
    let open: () => Promise<Awaited<ReturnType<typeof openDatabase>>>;
    let cleanup: () => Promise<void>;

    if (process.env.TEST_DATABASE_URL) {
      database = await createTestDatabase();
      const seed = await database.open();
      await seed.migrate();
      await seed.orm.insert(users).values({ id: randomUUID(), email, passwordHash: 'x' });
      await seed.close();
      const rest: NodeJS.ProcessEnv = { ...process.env };
      delete rest.DATABASE_URL;
      delete rest.TEST_DATABASE_URL;
      env = { ...rest, DATABASE_URL: database.url, NODE_ENV: 'test' };
      open = database.open;
      cleanup = () => database!.drop();
    } else {
      dataDir = mkdtempSync(join(tmpdir(), 'fluengo-admin-'));
      const dataPath = join(dataDir, 'pglite');
      const seed = await openDatabase({ dataDir: dataPath });
      await seed.migrate();
      await seed.orm.insert(users).values({ id: randomUUID(), email, passwordHash: 'x' });
      await seed.close();
      const rest: NodeJS.ProcessEnv = { ...process.env };
      delete rest.DATABASE_URL;
      delete rest.TEST_DATABASE_URL;
      delete rest.NODE_ENV;
      env = { ...rest, DATA_DIR: dataDir, NODE_ENV: 'test' };
      open = () => openDatabase({ dataDir: dataPath });
      cleanup = async () => void rmSync(dataDir!, { recursive: true, force: true });
    }

    const run = (...args: string[]) =>
      spawnSync(process.execPath, [script, ...args], { env, encoding: 'utf8', timeout: 30_000 });
    const roleOf = async () => {
      const db = await open();
      try {
        const [row] = await db.orm
          .select({ role: users.role })
          .from(users)
          .where(eq(users.email, email));
        return row?.role;
      } finally {
        await db.close();
      }
    };

    try {
      const granted = run(email);
      expect(granted.status, granted.stderr).toBe(0);
      expect(granted.stdout).toContain('admin');
      expect(granted.stdout + granted.stderr).not.toContain(email);
      expect(await roleOf()).toBe('admin');

      const removed = run(email, '--remover');
      expect(removed.status, removed.stderr).toBe(0);
      expect(removed.stdout + removed.stderr).not.toContain(email);
      expect(await roleOf()).toBe('user');

      const missing = run(missingEmail);
      expect(missing.status).toBe(1);
      expect(missing.stderr).toContain('Conta não encontrada');
      expect(missing.stdout + missing.stderr).not.toContain(missingEmail);

      const usage = run();
      expect(usage.status).toBe(1);
      const invalid = run('nao-e-email');
      expect(invalid.status).toBe(1);
      expect(invalid.stdout + invalid.stderr).not.toContain('nao-e-email');
    } finally {
      await cleanup();
    }
  }, 60_000);
});
