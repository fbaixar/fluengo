import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  answerPostSchema,
  apiErrorSchema,
  helpedResponseSchema,
  questionPostSchema,
  questionsResponseSchema,
} from '@fluengo/contracts';
import { learningConfig, postMessage } from '@fluengo/learning';
import { and, asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { createProfiles } from './community/profile.ts';
import { events, postReports, posts, profiles, rateLimits, users } from './db/schema.ts';
import { sha256 } from './security.ts';
import {
  createTestDatabase,
  startTestApp,
  type Reply,
  type TestApp,
  type TestDatabase,
} from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const lessonUnits = catalog.course('en')!.body.units[0]!.lessons;
const lessonId = lessonUnits[0]!.id;
const otherLessonId = lessonUnits[1]!.id;
const password = 'senha-segura-1';

let database: TestDatabase;
let t: TestApp;
let counter = 0;

beforeAll(async () => {
  database = await createTestDatabase();
  t = await startTestApp({ database, catalog });
});
afterAll(async () => {
  await t.close();
  await database.drop();
});
beforeEach(async () => {
  await t.reset();
});

interface Account {
  id: string;
  email: string;
  cookie: string;
}

async function participate(userId: string, community = true) {
  const service = createProfiles(t.db.orm, () => new Date());
  await service.ensure(t.db.orm, userId);
  await t.db.orm.update(profiles).set({ community }).where(eq(profiles.userId, userId));
}

async function signUp(community = true): Promise<Account> {
  const email = `pessoa${++counter}@example.com`;
  const reply = await t.register(email, password);
  const id = reply.body.user.id as string;
  if (community) await participate(id);
  return { id, email, cookie: reply.cookie! };
}

const ask = (who: Account, text: string, id = randomUUID(), lesson = lessonId) =>
  t.request('POST', `/lessons/${lesson}/questions`, {
    body: { id, text },
    cookie: who.cookie,
  });
const replyTo = (who: Account, questionId: string, text: string, id = randomUUID()) =>
  t.request('POST', `/questions/${questionId}/answers`, {
    body: { id, text },
    cookie: who.cookie,
  });
const list = (who: Account | undefined, lesson = lessonId, before?: string) => {
  const query = before ? `?before=${before}` : '';
  return t.request('GET', `/lessons/${lesson}/questions${query}`, {
    ...(who ? { cookie: who.cookie } : {}),
  });
};
const mark = (who: Account, answerId: string) =>
  t.request('POST', `/answers/${answerId}/helped`, { cookie: who.cookie });
const remove = (who: Account, postId: string) =>
  t.request('DELETE', `/posts/${postId}`, { cookie: who.cookie });
const report = (who: Account, postId: string, reason = 'spam') =>
  t.request('POST', `/posts/${postId}/reports`, {
    body: { reason },
    cookie: who.cookie,
  });

function expectError(reply: Reply, status: number, code: string) {
  expect(reply.status).toBe(status);
  const parsed = apiErrorSchema.parse(reply.body);
  expect(parsed.error.code).toBe(code);
  return parsed.error;
}

function parseQuestion(reply: Reply) {
  expect(reply.status).toBe(200);
  return questionPostSchema.parse(reply.body);
}

function parseAnswer(reply: Reply) {
  expect(reply.status).toBe(200);
  return helpedResponseSchema.parse(reply.body).answer;
}

async function newQuestion(who: Account, text = 'Como se diz bom dia?', lesson = lessonId) {
  return parseQuestion(await ask(who, text, randomUUID(), lesson));
}

async function newAnswer(who: Account, questionId: string, text = 'Diz "good morning".') {
  const reply = await replyTo(who, questionId, text);
  expect(reply.status).toBe(200);
  return answerPostSchema.parse(reply.body);
}

describe('conta e acesso', () => {
  it('exige conta e some com tudo quando a conta é excluída', async () => {
    expectError(await list(undefined), 401, 'UNAUTHENTICATED');
    expectError(
      await t.request('POST', `/lessons/${lessonId}/questions`, {
        body: { id: randomUUID(), text: 'Pergunta sem conta' },
      }),
      401,
      'UNAUTHENTICATED',
    );

    const author = await signUp();
    const helper = await signUp();
    const question = await newQuestion(author);
    await newAnswer(helper, question.id);

    const deleted = await t.request('DELETE', '/account', {
      body: { password },
      cookie: author.cookie,
    });
    expect(deleted.status).toBe(204);
    expectError(await list(author), 401, 'UNAUTHENTICATED');
    expect(await t.db.orm.select().from(posts)).toHaveLength(0);
    const empty = questionsResponseSchema.parse((await list(helper)).body);
    expect(empty.questions).toEqual([]);
  });

  it('deixa quem não participa ler, mas não publicar, responder, marcar nem denunciar', async () => {
    const author = await signUp();
    const helper = await signUp();
    const outsider = await signUp(false);
    const question = await newQuestion(author);
    const answer = await newAnswer(helper, question.id);

    const read = await list(outsider);
    expect(read.status).toBe(200);
    const page = questionsResponseSchema.parse(read.body);
    expect(page.questions).toHaveLength(1);
    expect(page.questions[0]!.author?.publicId).toMatch(/^FL-/);
    expect(page.questions[0]!.answers[0]!.id).toBe(answer.id);

    const before = (await t.db.orm.select().from(posts)).length;
    expectError(await ask(outsider, 'Quero perguntar também'), 409, 'COMMUNITY_REQUIRED');
    expectError(
      await replyTo(outsider, question.id, 'Quero responder também'),
      409,
      'COMMUNITY_REQUIRED',
    );
    expectError(await mark(outsider, answer.id), 409, 'COMMUNITY_REQUIRED');
    expectError(await report(outsider, question.id), 409, 'COMMUNITY_REQUIRED');
    expect(await t.db.orm.select().from(posts)).toHaveLength(before);
    expect(await t.db.orm.select().from(postReports)).toHaveLength(0);

    // Quem sai da comunidade continua lendo o que já publicou, mas aparece sem autor.
    await participate(author.id, false);
    const after = questionsResponseSchema.parse((await list(outsider)).body);
    expect(after.questions[0]!.author).toBeNull();
    expect(after.questions[0]!.mine).toBe(false);
    const own = questionsResponseSchema.parse((await list(author)).body);
    expect(own.questions[0]!.author).toBeNull();
    expect(own.questions[0]!.mine).toBe(true);
  });
});

describe('publicar', () => {
  it('valida lição, texto e problema; guarda o curso do catálogo e devolve HTML igual', async () => {
    const author = await signUp();
    const lessonsBefore = await t.db.orm.select().from(posts);

    expectError(
      await ask(author, 'Pergunta qualquer', randomUUID(), 'lição-que-não-existe'),
      404,
      'NOT_FOUND',
    );
    expectError(await list(author, 'lição-que-não-existe'), 404, 'NOT_FOUND');
    expect(await t.db.orm.select().from(posts)).toHaveLength(lessonsBefore.length);

    const withCourse = await t.request('POST', `/lessons/${lessonId}/questions`, {
      body: { id: randomUUID(), text: 'Quero mandar o curso', course: 'es-CO' },
      cookie: author.cookie,
    });
    expectError(withCourse, 400, 'VALIDATION_FAILED');
    expect(await t.db.orm.select().from(posts)).toHaveLength(lessonsBefore.length);

    const contact = 'me chama no (11) 98765-4321';
    const refusedPt = expectError(await ask(author, contact), 400, 'POST_REFUSED');
    expect(refusedPt.message).toBe(postMessage('contact')[0]);
    const refusedEs = await t.request('POST', `/lessons/${lessonId}/questions`, {
      body: { id: randomUUID(), text: contact },
      cookie: author.cookie,
      headers: { 'accept-language': 'es-CO' },
    });
    expect(expectError(refusedEs, 400, 'POST_REFUSED').message).toBe(postMessage('contact')[1]);
    const offensive = expectError(await ask(author, 'que MERDA de lição'), 400, 'POST_REFUSED');
    expect(offensive.message).toBe(postMessage('offensive')[0]);
    expect(await t.db.orm.select().from(posts)).toHaveLength(lessonsBefore.length);

    const html = '<b>oi</b> & <script>alert(1)</script>';
    const asked = await ask(author, html);
    expect(asked.headers.get('cache-control')).toBe('no-store');
    const question = parseQuestion(asked);
    expect(question.text).toBe(html);
    expect(question.mine).toBe(true);
    expect(question.answers).toEqual([]);
    const raw = JSON.stringify(question);
    expect(raw).not.toContain(author.email);
    expect(raw).not.toContain(author.id);

    const [stored] = await t.db.orm.select().from(posts).where(eq(posts.id, question.id));
    expect(stored).toMatchObject({ course: 'en', lessonId, body: html });

    const read = await list(author);
    expect(read.headers.get('cache-control')).toBe('no-store');
    expect(questionsResponseSchema.parse(read.body).questions[0]!.text).toBe(html);
  });

  it('o mesmo id devolve o que já publicou e conflita quando muda dono, lugar ou texto', async () => {
    const author = await signUp();
    const other = await signUp();
    const helper = await signUp();

    const id = randomUUID();
    const first = parseQuestion(await ask(author, 'Como se diz obrigado?', id));
    const answer = await newAnswer(helper, first.id);
    const replay = parseQuestion(await ask(author, 'Como se diz obrigado?', id));
    expect(replay).toMatchObject({ id: first.id, text: first.text, mine: true });
    expect(replay.createdAt).toBe(first.createdAt);
    expect(replay.answers.map((item) => item.id)).toEqual([answer.id]);
    expect(await t.db.orm.select().from(posts)).toHaveLength(2);

    expectError(await ask(author, 'Como se diz tchau?', id), 409, 'EVENT_CONFLICT');
    expectError(await ask(other, 'Como se diz obrigado?', id), 409, 'EVENT_CONFLICT');
    expectError(
      await ask(author, 'Como se diz obrigado?', id, otherLessonId),
      409,
      'EVENT_CONFLICT',
    );

    const answerId = randomUUID();
    const answered = await replyTo(author, first.id, 'De nada!', answerId);
    expect(answered.status).toBe(200);
    const answerPost = answerPostSchema.parse(answered.body);
    const answeredAgain = await replyTo(author, first.id, 'De nada!', answerId);
    expect(answeredAgain.status).toBe(200);
    expect(answerPostSchema.parse(answeredAgain.body)).toMatchObject({
      id: answerPost.id,
      createdAt: answerPost.createdAt,
      text: 'De nada!',
    });
    expectError(await replyTo(author, first.id, 'Outro texto', answerId), 409, 'EVENT_CONFLICT');
    expectError(await replyTo(other, first.id, 'De nada!', answerId), 409, 'EVENT_CONFLICT');

    const second = await newQuestion(author, 'Segunda dúvida');
    expectError(await replyTo(author, second.id, 'De nada!', answerId), 409, 'EVENT_CONFLICT');
    expectError(await replyTo(author, answer.id, 'Resposta de resposta'), 404, 'NOT_FOUND');

    const questionAsAnswerId = randomUUID();
    parseQuestion(await ask(author, 'Outra pergunta', questionAsAnswerId));
    expectError(
      await replyTo(author, questionAsAnswerId, 'Texto qualquer', questionAsAnswerId),
      409,
      'EVENT_CONFLICT',
    );
  });
});

describe('me ajudou', () => {
  it('marca só por quem perguntou, nunca a própria resposta, e uma vez mesmo com dois toques', async () => {
    const author = await signUp();
    const helper = await signUp();
    const stranger = await signUp();
    const question = await newQuestion(author);
    const answer = await newAnswer(helper, question.id);
    const ownReply = await replyTo(author, question.id, 'Eu mesmo respondi');
    const ownAnswer = answerPostSchema.parse(ownReply.body);

    expectError(await mark(stranger, answer.id), 403, 'FORBIDDEN');
    expectError(await mark(author, ownAnswer.id), 403, 'FORBIDDEN');
    const otherQuestion = await newQuestion(stranger, 'Dúvida de outra pessoa');
    const otherAnswer = await newAnswer(helper, otherQuestion.id);
    expectError(await mark(author, otherAnswer.id), 403, 'FORBIDDEN');

    const first = parseAnswer(await mark(author, answer.id));
    expect(first.helped).toBe(true);
    expect(first.mine).toBe(false);
    const again = parseAnswer(await mark(author, answer.id));
    expect(again.helped).toBe(true);

    const secondQuestion = await newQuestion(author, 'Outra dúvida');
    const secondAnswer = await newAnswer(helper, secondQuestion.id, 'Outra resposta');
    const [tapA, tapB] = await Promise.all([
      mark(author, secondAnswer.id),
      mark(author, secondAnswer.id),
    ]);
    expect(parseAnswer(tapA).helped).toBe(true);
    expect(parseAnswer(tapB).helped).toBe(true);

    const helps = await t.db.orm
      .select({ eventId: events.eventId })
      .from(events)
      .where(and(eq(events.userId, helper.id), eq(events.kind, 'help')));
    // Dois toques e uma repetição: um lançamento por resposta.
    expect(new Set(helps.map((row) => row.eventId)).size).toBe(2);
    expect(helps).toHaveLength(2);

    const [stored] = await t.db.orm.select().from(posts).where(eq(posts.id, secondAnswer.id));
    expect(stored!.helpedAt).not.toBeNull();
  });

  it('paga a ajuda conforme a semana e o mesmo autor, mesmo em pedidos cruzados', async () => {
    const author = await signUp();
    const helper = await signUp();
    const question = await newQuestion(author);
    const answers = [
      await newAnswer(helper, question.id, 'Primeira resposta'),
      await newAnswer(helper, question.id, 'Segunda resposta'),
      await newAnswer(helper, question.id, 'Terceira resposta'),
    ];
    for (const answer of answers)
      expect(parseAnswer(await mark(author, answer.id)).helped).toBe(true);

    const ledger = async () =>
      (
        await t.db.orm
          .select({ entry: events.entry })
          .from(events)
          .where(and(eq(events.userId, helper.id), eq(events.kind, 'help')))
          .orderBy(asc(events.seq))
      ).map((row) => (row.entry as { xp: number }).xp);
    expect(await ledger()).toEqual([5, 5, 0]);

    const nextWeek = await newAnswer(helper, question.id, 'Resposta da semana seguinte');
    t.advance(8 * 24 * 60 * 60);
    expect(parseAnswer(await mark(author, nextWeek.id)).helped).toBe(true);
    expect(await ledger()).toEqual([5, 5, 0, 5]);

    // Duas conversas cruzadas, cada uma marcando a resposta da outra, sem travar.
    const a = await signUp();
    const b = await signUp();
    const questionA = await newQuestion(a, 'Pergunta da Ana?');
    const questionB = await newQuestion(b, 'Pergunta do Bia?');
    const answerByB = await newAnswer(b, questionA.id, 'Resposta do Bia');
    const answerByA = await newAnswer(a, questionB.id, 'Resposta da Ana');
    const [crossA, crossB] = await Promise.all([mark(a, answerByB.id), mark(b, answerByA.id)]);
    expect(parseAnswer(crossA).helped).toBe(true);
    expect(parseAnswer(crossB).helped).toBe(true);
  });
});

describe('denúncias, esconder e revisão', () => {
  it('esconde na terceira pessoa diferente, sem somar repetida nem contar a própria', async () => {
    const author = await signUp();
    const helper = await signUp();
    const reporters = [await signUp(), await signUp(), await signUp()];
    const question = await newQuestion(author);
    const answer = await newAnswer(helper, question.id);

    expectError(await report(author, question.id), 403, 'FORBIDDEN');
    expect(await t.db.orm.select().from(postReports)).toHaveLength(0);

    const [r1, r2, r3] = reporters as [Account, Account, Account];
    expect((await report(r1, answer.id, 'spam')).status).toBe(204);
    expect((await report(r1, answer.id, 'offensive')).status).toBe(204);
    expect(await t.db.orm.select().from(postReports)).toHaveLength(1);
    expect((await report(r2, answer.id)).status).toBe(204);
    expect(await t.db.orm.select().from(postReports)).toHaveLength(2);
    const beforeHide = questionsResponseSchema.parse((await list(author)).body);
    expect(beforeHide.questions[0]!.answers.map((item) => item.id)).toEqual([answer.id]);

    expect((await report(r3, answer.id)).status).toBe(204);
    const [answerRow] = await t.db.orm.select().from(posts).where(eq(posts.id, answer.id));
    expect(answerRow!.hiddenAt).not.toBeNull();
    const forAuthor = questionsResponseSchema.parse((await list(author)).body);
    expect(forAuthor.questions[0]!.answers).toEqual([]);
    const forHelper = questionsResponseSchema.parse((await list(helper)).body);
    expect(forHelper.questions[0]!.answers).toMatchObject([{ id: answer.id, mine: true }]);
    const forOther = questionsResponseSchema.parse((await list(r1)).body);
    expect(forOther.questions[0]!.answers).toEqual([]);

    // A resposta que some leva junto a dúvida escondida, mas quem perguntou ainda vê a sua.
    const secondAnswer = await newAnswer(helper, question.id, 'Outra resposta');
    for (const reporter of reporters)
      expect((await report(reporter, question.id)).status).toBe(204);
    const hiddenQuestion = await t.db.orm.select().from(posts).where(eq(posts.id, question.id));
    expect(hiddenQuestion[0]!.hiddenAt).not.toBeNull();
    const others = questionsResponseSchema.parse((await list(r1)).body);
    expect(others.questions).toEqual([]);
    const mine = questionsResponseSchema.parse((await list(author)).body);
    expect(mine.questions.map((item) => item.id)).toEqual([question.id]);
    expect(mine.questions[0]!.mine).toBe(true);
    expect(mine.questions[0]!.answers.map((item) => item.id)).toContain(secondAnswer.id);
  });

  it('não esconde de novo o que já foi revisado e mantido', async () => {
    const author = await signUp();
    const reporters = [await signUp(), await signUp(), await signUp()];
    const question = await newQuestion(author, 'Dúvida já revisada');
    await t.db.orm.update(posts).set({ reviewedAt: new Date() }).where(eq(posts.id, question.id));
    for (const reporter of reporters)
      expect((await report(reporter, question.id)).status).toBe(204);

    const [stored] = await t.db.orm.select().from(posts).where(eq(posts.id, question.id));
    expect(stored!.hiddenAt).toBeNull();
    expect(questionsResponseSchema.parse((await list(reporters[0]!)).body).questions).toHaveLength(
      1,
    );
    expect(await t.db.orm.select().from(postReports)).toHaveLength(
      learningConfig.community.reportsToHide,
    );
    expectError(await report(reporters[0]!, randomUUID()), 404, 'NOT_FOUND');
  });
});

describe('apagar', () => {
  it('apaga só a própria; nem admin apaga a de outra pessoa por aqui', async () => {
    const author = await signUp();
    const helper = await signUp();
    const other = await signUp();
    const admin = await signUp(false);
    await t.db.orm.update(users).set({ role: 'admin' }).where(eq(users.id, admin.id));

    const question = await newQuestion(author);
    const answer = await newAnswer(helper, question.id);
    expectError(await remove(other, question.id), 403, 'FORBIDDEN');
    expectError(await remove(other, answer.id), 403, 'FORBIDDEN');

    expect((await remove(helper, answer.id)).status).toBe(204);
    const afterAnswer = questionsResponseSchema.parse((await list(author)).body);
    expect(afterAnswer.questions[0]!.answers).toEqual([]);
    expect((await remove(author, question.id)).status).toBe(204);
    expect(await t.db.orm.select().from(posts)).toHaveLength(0);
    expectError(await remove(author, question.id), 404, 'NOT_FOUND');

    const second = await newQuestion(author, 'Segunda dúvida');
    const secondAnswer = await newAnswer(helper, second.id);
    expect(await t.db.orm.select().from(posts)).toHaveLength(2);
    expectError(await remove(admin, second.id), 403, 'FORBIDDEN');
    expect((await remove(author, second.id)).status).toBe(204);
    expect(await t.db.orm.select().from(posts)).toHaveLength(0);
    expect((await list(author)).status).toBe(200);
    expect(
      questionsResponseSchema.parse((await list(author)).body).questions.map((item) => item.id),
    ).not.toContain(second.id);
    expect(secondAnswer.id).toBeTruthy();

    // Quem escreveu ainda apaga a própria mensagem escondida.
    const third = await newQuestion(author, 'Terceira dúvida');
    const reporters = [await signUp(), await signUp(), await signUp()];
    for (const reporter of reporters) expect((await report(reporter, third.id)).status).toBe(204);
    expect((await remove(author, third.id)).status).toBe(204);
    expect(await t.db.orm.select().from(posts)).toHaveLength(0);
  });

  it('marcar, responder, denunciar e apagar ao mesmo tempo não trava nem dá erro interno', async () => {
    const author = await signUp();
    const helper = await signUp();
    const other = await signUp();
    for (let round = 0; round < 6; round += 1) {
      const question = await newQuestion(author, `Dúvida ${round}`);
      const answer = await newAnswer(helper, question.id);
      const replies = await Promise.all([
        mark(author, answer.id),
        remove(helper, answer.id),
        replyTo(other, question.id, 'Também quero saber'),
        report(other, answer.id),
        remove(author, question.id),
      ]);
      for (const reply of replies) expect([200, 201, 204, 404]).toContain(reply.status);
    }
    expect(await t.db.orm.select().from(posts)).toHaveLength(0);
  });
});

describe('proteções', () => {
  it('confere a conta esperada em toda escrita', async () => {
    const author = await signUp();
    const helper = await signUp();
    const question = await newQuestion(author);
    const answer = await newAnswer(helper, question.id);
    const wrong = { 'x-fluengo-expected-user': randomUUID() };
    const writes = [
      () =>
        t.request('POST', `/lessons/${lessonId}/questions`, {
          body: { id: randomUUID(), text: 'Pergunta com conta errada' },
          cookie: author.cookie,
          headers: wrong,
        }),
      () =>
        t.request('POST', `/questions/${question.id}/answers`, {
          body: { id: randomUUID(), text: 'Resposta com conta errada' },
          cookie: helper.cookie,
          headers: wrong,
        }),
      () =>
        t.request('POST', `/answers/${answer.id}/helped`, {
          cookie: author.cookie,
          headers: wrong,
        }),
      () => t.request('DELETE', `/posts/${question.id}`, { cookie: author.cookie, headers: wrong }),
      () =>
        t.request('POST', `/posts/${question.id}/reports`, {
          body: { reason: 'spam' },
          cookie: helper.cookie,
          headers: wrong,
        }),
    ];
    for (const write of writes) expectError(await write(), 409, 'ACCOUNT_CHANGED');
    expect(await t.db.orm.select().from(posts)).toHaveLength(2);
    expect(await t.db.orm.select().from(postReports)).toHaveLength(0);
    const [stored] = await t.db.orm.select().from(posts).where(eq(posts.id, answer.id));
    expect(stored!.helpedAt).toBeNull();
  });

  it('aplica o limite community em toda escrita', async () => {
    const author = await signUp();
    const helper = await signUp();
    const question = await newQuestion(author);
    const answer = await newAnswer(helper, question.id);
    await t.db.orm
      .insert(rateLimits)
      .values({
        key: `community:account:${sha256(author.email)}`,
        count: 60,
        resetAt: new Date('2099-01-01T00:00:00.000Z'),
      })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: { count: 60, resetAt: new Date('2099-01-01T00:00:00.000Z') },
      });

    const writes = [
      () => ask(author, 'Mais uma pergunta qualquer'),
      () => replyTo(author, question.id, 'Mais uma resposta qualquer'),
      () => mark(author, answer.id),
      () => remove(author, question.id),
      () => report(author, question.id),
    ];
    for (const write of writes) {
      const error = expectError(await write(), 429, 'RATE_LIMITED');
      expect(error.message).toBeTruthy();
    }
    expect(await t.db.orm.select().from(posts)).toHaveLength(2);
    expect(await t.db.orm.select().from(postReports)).toHaveLength(0);
    const [stored] = await t.db.orm.select().from(posts).where(eq(posts.id, answer.id));
    expect(stored!.helpedAt).toBeNull();
  });
});

describe('página de dúvidas', () => {
  it('traz 20 por (created_at, id), sem pular nem repetir empates', async () => {
    const author = await signUp();
    const created: string[] = [];
    for (let index = 0; index < 25; index += 1) {
      const question = await newQuestion(author, `Dúvida número ${index}`);
      created.push(question.id);
    }
    const withAnswer = created[0]!;
    const answer = await newAnswer(author, withAnswer, 'Respondendo a minha própria dúvida');
    const fixed = new Date('2026-12-01T12:00:00.000Z');
    await t.db.orm.update(posts).set({ createdAt: fixed }).where(eq(posts.lessonId, lessonId));

    const expected = [...created].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
    const firstReply = await list(author);
    expect(firstReply.status).toBe(200);
    const first = questionsResponseSchema.parse(firstReply.body);
    expect(first.questions).toHaveLength(20);
    expect(first.more).toBe(true);
    expect(first.questions.map((item) => item.id)).toEqual(expected.slice(0, 20));

    const secondReply = await list(author, lessonId, first.questions.at(-1)!.id);
    expect(secondReply.status).toBe(200);
    const second = questionsResponseSchema.parse(secondReply.body);
    expect(second.questions).toHaveLength(5);
    expect(second.more).toBe(false);
    expect(second.questions.map((item) => item.id)).toEqual(expected.slice(20));

    const all = [...first.questions, ...second.questions];
    expect(new Set(all.map((item) => item.id)).size).toBe(25);
    expect(all.find((item) => item.id === withAnswer)!.answers.map((item) => item.id)).toEqual([
      answer.id,
    ]);
    expectError(await list(author, lessonId, randomUUID()), 404, 'NOT_FOUND');
  });
});

it('apagar a dúvida não devolve a cota semanal de ajudas da mesma dupla', async () => {
  const asker = await signUp();
  const helper = await signUp();
  for (let i = 0; i < 4; i++) {
    const question = await newQuestion(asker, `Dúvida número ${i}`);
    const answer = await newAnswer(helper, question.id);
    parseAnswer(await mark(asker, answer.id));
    expect((await remove(asker, question.id)).status).toBeLessThan(300);
  }
  const paid = await t.db.orm
    .select({ entry: events.entry })
    .from(events)
    .where(and(eq(events.userId, helper.id), eq(events.kind, 'help')))
    .orderBy(asc(events.seq));
  const { perPersonWeek } = learningConfig.community.help;
  expect(paid.map(({ entry }) => (entry as { xp: number }).xp > 0)).toEqual(
    Array.from({ length: 4 }, (_, i) => i < perPersonWeek),
  );
});
