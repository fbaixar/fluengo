import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  accountExportResponseSchema,
  fluiResponseSchema,
  progressResponseSchema,
  progressSummaryResponseSchema,
  reviewQueueResponseSchema,
  shopResponseSchema,
  syncResponseSchema,
  type Lesson,
} from '@fluengo/contracts';
import { learningConfig, localDay, addDays } from '@fluengo/learning';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog, type Catalog } from './catalog.ts';
import { events as eventRows } from './db/schema.ts';
import { readsPerMinute } from './progress/routes.ts';
import { commandsPerBatch, createProgress, eventsPerDay } from './progress/store.ts';
import { sha256 } from './security.ts';
import { createTestDatabase, startTestApp, type TestApp, type TestDatabase } from './testing.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));

const unit = 'en-pre-a1-u01';
const lessons = catalog.course('en')!.body.units.find((u) => u.id === unit)!.lessons;
const [first, second] = lessons.map((lesson) => lesson.id) as [string, string];
const lessonOf = (id: string) => catalog.lesson(id)!.body;

let database: TestDatabase;
let t: TestApp;
let cookie: string;
let owner: string;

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
  const a = await t.register('ana@example.com');
  cookie = a.cookie!;
  owner = a.body.user.id;
});

/** Outra API sobre o mesmo banco: outra versão do conteúdo, ou outro registro de log. */
const beside = (options: Parameters<typeof startTestApp>[0]) =>
  startTestApp({
    ...options,
    database: {
      open: async () => ({ ...t.db, close: async () => {} }),
      drop: async () => {},
    },
  });

const DAY = 86_400;
/** Instante relativo a agora; dias inteiros atrás são sempre dias locais diferentes. */
const at = (seconds = 0) => new Date(Date.now() + seconds * 1000).toISOString();
const get = (path: string, as = cookie) => t.request('GET', path, { cookie: as });
const post = (path: string, body: unknown, as = cookie) =>
  t.request('POST', path, { body, cookie: as });
const put = (path: string, body: unknown, as = cookie) =>
  t.request('PUT', path, { body, cookie: as });

const done = (lessonId: string, occurredAt = at(), eventId: string = randomUUID()) => ({
  eventId,
  lessonId,
  lessonVersion: lessonOf(lessonId).version,
  occurredAt,
});
const complete = (lessonId: string, occurredAt?: string, as = cookie) =>
  post('/progress/lessons', done(lessonId, occurredAt), as);
/** As quatro lições da unidade: 80 XP, 40 sementes e o bônus de 25. */
async function completeUnit(as = cookie) {
  for (const { id } of lessons) expect((await complete(id, undefined, as)).status).toBe(200);
}
const progress = async (course = 'en', as = cookie) =>
  progressResponseSchema.parse((await get(`/progress?course=${course}`, as)).body);
const summary = async (as = cookie) =>
  progressSummaryResponseSchema.parse((await get('/progress/summary', as)).body);
const flui = async (as = cookie) => fluiResponseSchema.parse((await get('/flui', as)).body);
const command = (body: Record<string, unknown> = {}) => ({
  eventId: randomUUID(),
  occurredAt: at(),
  ...body,
});
const buy = (itemId: string, body = command({ itemId })) => post('/shop/purchases', body);

it('recusa o lote inteiro sem a conta esperada ou com cookie de outra conta', async () => {
  const b = await t.register('outra@example.com');
  const body = {
    guest: true,
    timeZone: 'America/Bogota',
    events: [
      { kind: 'lessonCompleted', ...done(first) },
      { kind: 'name', ...command({ name: 'Pipoca' }) },
    ],
  };
  expect(code(await post('/progress/sync', body))).toEqual([400, 'VALIDATION_FAILED']);
  const headers = { 'x-fluengo-expected-user': owner };
  for (const [method, path, payload] of [
    ['POST', '/progress/sync', body],
    ['PUT', '/progress/weekly-goal', { course: 'en', days: 3 }],
    ['PUT', '/flui/name', command({ name: 'Lili' })],
    ['POST', '/placement', { course: 'en' }],
  ] as const) {
    expect(
      code(await t.request(method, path, { body: payload, cookie: b.cookie, headers })),
    ).toEqual([409, 'ACCOUNT_CHANGED']);
  }
  for (const table of ['events', 'study_profiles', 'weekly_goals', 'placement_attempts'])
    expect(await rows(table)).toHaveLength(0);
});

const sync = async (events: unknown[], extra: Record<string, unknown> = {}, as = cookie) => {
  const reply = await t.request('POST', '/progress/sync', {
    body: { ...extra, events },
    cookie: as,
    headers: { 'x-fluengo-expected-user': owner },
  });
  expect(reply.status).toBe(200);
  return syncResponseSchema.parse(reply.body).results;
};
const code = (reply: { status: number; body: { error?: { code?: string } } }) => [
  reply.status,
  reply.body.error?.code,
];
const rows = async (table: string) => (await t.db.dump())[table]!;

describe('lição', () => {
  it('dá o XP do servidor, uma vez por evento', async () => {
    const event = done(first);
    const reply = await post('/progress/lessons', event);
    expect(reply.body).toEqual({
      eventId: event.eventId,
      xpAwarded: learningConfig.xp.lessonFirst,
    });
    expect((await post('/progress/lessons', event)).body).toEqual(reply.body);
    expect(await progress()).toMatchObject({
      course: 'en',
      level: 'pre-a1',
      xp: 20,
      studyDays: 1,
      daysThisWeek: 1,
      completedLessonIds: [first],
    });
    expect(await progress('es-CO')).toMatchObject({ xp: 0, completedLessonIds: [], studyDays: 1 });
    expect(await summary()).toMatchObject({ xp: 20, seeds: 10, stage: 'filhote', studyDays: 1 });
  });

  it('recusa o mesmo identificador em outro tipo de evento', async () => {
    const event = done(first);
    await post('/progress/lessons', event);
    const buying = command({ eventId: event.eventId, itemId: 'mirtilos' });
    expect(code(await buy('mirtilos', buying as never))).toEqual([409, 'EVENT_CONFLICT']);
  });

  it('exige sessão e lição que exista', async () => {
    expect(code(await t.request('GET', '/flui'))).toEqual([401, 'UNAUTHENTICATED']);
    const unknown = { ...done(first), lessonId: 'en-pre-a1-u99-l01' };
    expect(code(await post('/progress/lessons', unknown))).toEqual([404, 'NOT_FOUND']);
    expect(code(await post('/progress/lessons', { lessonId: first }))).toEqual([
      400,
      'VALIDATION_FAILED',
    ]);
  });

  it('não paga o bônus de unidade duas vezes', async () => {
    await completeUnit();
    expect(await flui()).toMatchObject({ xp: 80, seeds: 65, owned: ['oculos-leitura'] });
    await complete(first);
    expect((await flui()).seeds).toBe(67);
  });

  it('recusa a meta se a conta deixou de existir depois da autenticação', async () => {
    const store = createProgress(t.db.orm, catalog, () => new Date());
    await expect(
      store.setWeeklyGoal(randomUUID(), { id: undefined, guest: false }, 'en', 5),
    ).rejects.toThrow('UNAUTHENTICATED');
  });

  it('guarda a meta semanal de cada curso', async () => {
    expect((await progress()).weeklyGoal).toBe(3);
    expect((await put('/progress/weekly-goal', { course: 'en', days: 5 })).status).toBe(204);
    expect((await put('/progress/weekly-goal', { course: 'en', days: 6 })).status).toBe(204);
    expect((await progress()).weeklyGoal).toBe(6);
    expect((await progress('es-CO')).weeklyGoal).toBe(3);
  });
});

describe('respostas', () => {
  const choose = () => lessonOf(first).lesson.steps.find((step) => step.type === 'choose')!;
  const answer = (optionId: string, extra: Record<string, unknown> = {}) => ({
    ...done(first),
    stepId: choose().id,
    answer: { type: 'choose', optionId },
    ...extra,
  });

  it('corrige de novo no servidor e não dá XP por resposta', async () => {
    const right = choose() as Extract<Lesson['steps'][number], { type: 'choose' }>;
    const event = answer(right.answerId);
    const reply = await post('/progress/answers', event);
    expect(reply.body).toEqual({ eventId: event.eventId, result: 'correct', xpAwarded: 0 });
    expect((await post('/progress/answers', event)).body).toEqual(reply.body);
    expect((await post('/progress/answers', answer('nao-existe'))).body.result).toBe('incorrect');
    expect((await summary()).studyDays).toBe(0);
  });

  it('recusa passo que não existe ou resposta de outro tipo', async () => {
    expect(code(await post('/progress/answers', answer('a', { stepId: 's99' })))).toEqual([
      404,
      'NOT_FOUND',
    ]);
    const wrongType = answer('a', { answer: { type: 'type', text: 'hi' } });
    expect(code(await post('/progress/answers', wrongType))).toEqual([400, 'VALIDATION_FAILED']);
  });

  it('não guarda o que foi digitado ou falado', async () => {
    const speak = lessonOf(first).lesson.steps.find((step) => step.type === 'speak')!;
    const spoken = { type: 'speak', transcript: 'segredo falado' };
    await post('/progress/answers', answer('', { stepId: speak.id, answer: spoken }));
    expect(JSON.stringify(await t.db.dump())).not.toContain('segredo falado');
  });
});

describe('lição que mudou de versão', () => {
  const step = lessonOf(first).lesson.steps.find((s) => s.type === 'choose')!;
  const old = lessonOf(first);
  /** A mesma lição depois de editada: a opção certa mudou. */
  const edited: Lesson = {
    ...old.lesson,
    steps: old.lesson.steps.map((s) =>
      s.id === step.id && s.type === 'choose'
        ? { ...s, answerId: s.options.find((o) => o.id !== s.answerId)!.id }
        : s,
    ),
  };
  const version = sha256(JSON.stringify(edited));
  const newer: Catalog = {
    ...catalog,
    lesson: (id) =>
      id === first ? { body: { lesson: edited, version }, etag: version } : catalog.lesson(id),
  };
  const answered = (lessonVersion: string) => ({
    eventId: randomUUID(),
    lessonId: first,
    lessonVersion,
    stepId: step.id,
    answer: { type: 'choose', optionId: (step as { answerId: string }).answerId },
    occurredAt: at(),
  });

  it('corrige com a versão que a pessoa viu, mesmo depois da troca', async () => {
    const after = await beside({ catalog: newer });
    try {
      const send = (body: unknown) => after.request('POST', '/progress/answers', { body, cookie });
      expect((await send(answered(old.version))).body.result).toBe('correct');
      expect((await send(answered(version))).body.result).toBe('incorrect');
      expect(code(await send(answered('f'.repeat(64))))).toEqual([409, 'LESSON_CHANGED']);
      // Concluir não depende do conteúdo: nunca é recusado por causa da versão.
      const event = { ...done(first), lessonVersion: 'f'.repeat(64) };
      const reply = await after.request('POST', '/progress/lessons', { body: event, cookie });
      expect(reply.body.xpAwarded).toBe(20);
    } finally {
      await after.close();
    }
  });
});

describe('lição retirada do conteúdo', () => {
  const lastId = lessons.at(-1)!.id;
  const detail = catalog.course('en')!;
  const without: Catalog = {
    ...catalog,
    course: (id) =>
      id === 'en'
        ? {
            ...detail,
            body: {
              ...detail.body,
              units: detail.body.units.map((u) => ({
                ...u,
                lessons: u.lessons.filter((lesson) => lesson.id !== lastId),
              })),
            },
          }
        : catalog.course(id),
    lesson: (id) => (id === lastId ? undefined : catalog.lesson(id)),
  };

  it('ainda aceita o que foi estudado nela e deixa de exigi-la na unidade', async () => {
    const after = await beside({ catalog: without });
    try {
      const send = (path: string, body: unknown) => after.request('POST', path, { body, cookie });
      for (const { id } of lessons.slice(0, -1)) await send('/progress/lessons', done(id));
      expect((await flui()).owned).toContain('oculos-leitura');
      expect((await send('/progress/lessons', done(lastId))).body.xpAwarded).toBe(20);
    } finally {
      await after.close();
    }
  });
});

describe('horário do aparelho', () => {
  it('traz o futuro para agora, sem abrir dias novos', async () => {
    await complete(first);
    const awarded = [];
    for (let day = 1; day <= 6; day += 1) {
      awarded.push((await complete(first, at(day * DAY))).body.xpAwarded);
    }
    expect(awarded).toEqual([5, 5, 5, 0, 0, 0]);
    expect((await summary()).studyDays).toBe(1);
  });

  it('não aceita passado sem limite', async () => {
    for (const days of [400, 200, 90]) await complete(first, at(-days * DAY));
    expect((await summary()).studyDays).toBe(1);
    await complete(first, at(-29 * DAY));
    expect((await summary()).studyDays).toBe(2);
  });

  it('não cria dia extra quando o fuso muda', async () => {
    // 14:30 UTC: 11:30 em São Paulo e 04:30 do dia seguinte em Kiritimati.
    const yesterday = new Date(Date.now() - DAY * 1000);
    yesterday.setUTCHours(14, 30, 0, 0);
    const occurredAt = yesterday.toISOString();
    await complete(first, occurredAt);
    const zone = { timeZone: 'Pacific/Kiritimati' };
    expect((await put('/progress/time-zone', zone)).status).toBe(204);
    await complete(second, occurredAt);
    expect((await summary()).studyDays).toBe(1);
  });

  it('recusa fuso que não existe', async () => {
    for (const timeZone of ['Lugar/Nenhum', '+03:00']) {
      expect(code(await put('/progress/time-zone', { timeZone }))).toEqual([
        400,
        'VALIDATION_FAILED',
      ]);
    }
  });
});

describe('revisão', () => {
  const vocabulary = lessonOf(first).lesson.vocabulary;
  const queue = async () =>
    reviewQueueResponseSchema.parse((await get('/review?course=en')).body).items;
  const review = (itemId: string, text: string, occurredAt = at()) =>
    post('/review/answers', { eventId: randomUUID(), itemId, text, occurredAt });

  it('agenda as palavras da lição e corrige no servidor', async () => {
    await complete(first, at(-2 * DAY));
    const items = await queue();
    expect(items.map((i) => i.vocabularyId).sort()).toEqual(vocabulary.map((v) => v.id).sort());
    const [item] = items;
    const reply = await review(item!.itemId, item!.target.toUpperCase());
    expect(reply.body).toMatchObject({ result: 'correct', xpAwarded: 1 });
    expect((await queue()).map((i) => i.itemId)).not.toContain(item!.itemId);
    const card = (await rows('review_cards')).find((row) => row.item_id === item!.itemId);
    expect(card).toMatchObject({ box: 1 });
  });

  it('paga cada item uma vez por dia', async () => {
    await complete(first, at(-2 * DAY));
    const [item] = await queue();
    expect((await review(item!.itemId, 'errado')).body).toMatchObject({
      result: 'incorrect',
      xpAwarded: 1,
    });
    expect((await review(item!.itemId, item!.target)).body.xpAwarded).toBe(0);
    expect((await summary()).xp).toBe(21);
  });

  it('não revisa o que a pessoa não estudou', async () => {
    expect(code(await review(vocabulary[0]!.id, 'hello'))).toEqual([404, 'NOT_FOUND']);
  });

  it('não passa de 20 por dia', async () => {
    for (const { id } of lessons) await complete(id, at(-3 * DAY));
    const items = await queue();
    expect(items).toHaveLength(learningConfig.review.perDay);
    for (const item of items.slice(0, 3)) await review(item.itemId, item.target);
    expect(await queue()).toHaveLength(17);
  });
});

describe('história', () => {
  const story = (storyId: string) => ({ ...command(), course: 'en', storyId });
  const key = 'en-story-where-is-my-key';

  it('rende XP uma vez e só se existir', async () => {
    expect((await post('/progress/stories', story(key))).body.xpAwarded).toBe(10);
    expect((await post('/progress/stories', story(key))).body.xpAwarded).toBe(0);
    expect(code(await post('/progress/stories', story('inventada')))).toEqual([404, 'NOT_FOUND']);
  });
});

describe('loja e filhote', () => {
  it('mostra preço, posse e o motivo de não poder comprar', async () => {
    await completeUnit();
    const shop = shopResponseSchema.parse((await get('/shop')).body);
    const by = new Map(shop.items.map((entry) => [entry.item.id, entry]));
    expect(shop.seeds).toBe(65);
    expect(by.get('bone-caminhada')).toMatchObject({ cost: 40, owned: false, blocked: null });
    expect(by.get('chapeu-explorador')).toMatchObject({ blocked: 'STAGE_REQUIRED' });
    expect(by.get('oculos-leitura')).toMatchObject({ cost: null, owned: true });
  });

  it('compra, veste, tira e dá comida', async () => {
    await completeUnit();
    expect((await buy('bone-caminhada')).body).toMatchObject({ seeds: 25 });
    expect(code(await buy('bone-caminhada'))).toEqual([409, 'ALREADY_OWNED']);
    expect(code(await buy('oculos-redondos'))).toEqual([409, 'INSUFFICIENT_SEEDS']);
    expect(code(await buy('nao-existe'))).toEqual([404, 'NOT_FOUND']);
    const wear = (itemId: string | null) =>
      put('/flui/wear', command({ category: 'chapeu', itemId }));
    expect((await wear('bone-caminhada')).body.wearing).toEqual({ chapeu: 'bone-caminhada' });
    expect((await wear(null)).body.wearing).toEqual({});
    expect(code(await wear('gorro-la'))).toEqual([409, 'NOT_OWNED']);

    expect((await buy('mirtilos')).body.food).toEqual({ mirtilos: 1 });
    const fed = await post('/flui/feed', command({ itemId: 'mirtilos' }));
    expect(fed.body).toMatchObject({ food: {}, affection: 1 });
  });

  it('repetir o pedido de compra não cobra de novo', async () => {
    await completeUnit();
    const body = command({ itemId: 'mirtilos' });
    await buy('mirtilos', body);
    expect((await buy('mirtilos', body)).body).toMatchObject({ seeds: 55, food: { mirtilos: 1 } });
  });

  it('dá nome depois que o ovo nasce, recusando com gentileza', async () => {
    const rename = (name: string) => put('/flui/name', command({ name }));
    expect(code(await rename('Pipoca'))).toEqual([409, 'STAGE_REQUIRED']);
    await complete(first);
    expect((await rename('pipoca-flui')).body).toMatchObject({
      name: 'Pipoca',
      displayName: 'Pipoca-Flui',
    });
    const refused = await rename('merda');
    expect(code(refused)).toEqual([400, 'NAME_REFUSED']);
    expect(refused.body.error.message).toBe('Que tal outro nome para o seu filhote?');
    expect(refused.text).not.toContain('merda');
    expect((await flui()).name).toBe('Pipoca');
  });
});

describe('lote sem conexão', () => {
  const lessonEvent = (lessonId: string, occurredAt: string) => ({
    kind: 'lessonCompleted',
    ...done(lessonId, occurredAt),
  });
  const nameEvent = (name: string, occurredAt = at()) => ({
    kind: 'name',
    eventId: randomUUID(),
    occurredAt,
    name,
  });

  it('aplica em ordem de horário, responde por evento e não derruba os bons', async () => {
    const events = [
      nameEvent('Pipoca', at(-10)),
      { kind: 'lessonCompleted', eventId: 'ruim' },
      lessonEvent(first, at(-60)),
      { kind: 'buy', eventId: randomUUID(), occurredAt: at(), itemId: 'chapeu-explorador' },
      42,
    ];
    const results = await sync(events);
    expect(results.map((r) => [r.status, 'code' in r ? r.code : undefined])).toEqual([
      ['applied', undefined],
      ['rejected', 'VALIDATION_FAILED'],
      ['applied', undefined],
      ['rejected', 'STAGE_REQUIRED'],
      ['rejected', 'VALIDATION_FAILED'],
    ]);
    expect(results[1]!.eventId).toBe('ruim');
    expect(await flui()).toMatchObject({ name: 'Pipoca', xp: 20 });

    const again = await sync(events);
    expect(again.map((r) => r.status)).toEqual([
      'duplicate',
      'rejected',
      'duplicate',
      'rejected',
      'rejected',
    ]);
    expect((await flui()).xp).toBe(20);
  });

  it('isola identificadores com byte nulo antes de consultar o banco', async () => {
    const results = await sync([
      lessonEvent(first, at(-60)),
      { ...lessonEvent(first, at(-30)), lessonId: first + '\0' },
      command({ kind: 'review', itemId: 'a\0b', text: 'hello' }),
      lessonEvent(second, at()),
    ]);
    expect(results.map((r) => ('code' in r ? r.code : r.status))).toEqual([
      'applied',
      'VALIDATION_FAILED',
      'VALIDATION_FAILED',
      'applied',
    ]);
    expect((await progress()).completedLessonIds).toEqual([first, second]);
  });

  it('aceita o mesmo evento repetido dentro do lote uma vez', async () => {
    const event = lessonEvent(first, at());
    expect((await sync([event, event])).map((r) => r.status)).toEqual(['applied', 'duplicate']);
    expect((await flui()).xp).toBe(20);
  });

  it('cabe um lote cheio', async () => {
    const events = Array.from({ length: 200 }, () => lessonEvent(first, at()));
    expect(await sync(events)).toHaveLength(200);
  });

  it('leva o progresso e o nome do visitante para a conta nova', async () => {
    const events = [lessonEvent(first, at(-DAY)), nameEvent('Pipoca')];
    await sync(events, { guest: true, timeZone: 'America/Bogota' });
    expect(await flui()).toMatchObject({ name: 'Pipoca', xp: 20 });
  });

  it('soma o visitante à conta que já tem progresso e mantém o nome dela', async () => {
    const account = done(first, at(-2 * DAY));
    await post('/progress/lessons', account);
    await put('/flui/name', command({ name: 'Bento' }));
    const events = [
      { kind: 'lessonCompleted', ...account },
      lessonEvent(second, at(-DAY)),
      nameEvent('Pipoca'),
    ];
    const results = await sync(events, { guest: true });
    expect(results.map((r) => r.status)).toEqual(['duplicate', 'applied', 'duplicate']);
    expect(await flui()).toMatchObject({ name: 'Bento', xp: 40 });
  });
});

describe('pedidos simultâneos', () => {
  it('não gastam o mesmo saldo duas vezes', async () => {
    await completeUnit();
    const replies = await Promise.all([buy('bone-caminhada'), buy('oculos-redondos')]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await flui()).seeds).toBe(25);
  });

  it('gravam o mesmo evento uma vez só', async () => {
    const event = done(first);
    const replies = await Promise.all(
      Array.from({ length: 5 }, () => post('/progress/lessons', event)),
    );
    expect(replies.map((r) => r.body.xpAwarded)).toEqual([20, 20, 20, 20, 20]);
    expect(await rows('events')).toHaveLength(1);
  });

  it('pagam a primeira vez de uma lição a um só', async () => {
    const replies = await Promise.all([complete(first), complete(first)]);
    expect(replies.map((r) => r.body.xpAwarded).sort()).toEqual([20, 5]);
  });

  // O PGlite tem uma só conexão; a fila na linha do usuário só se prova no PostgreSQL do CI.
  it.skipIf(!process.env.TEST_DATABASE_URL)(
    'esperam na linha do usuário antes de ler o livro',
    async () => {
      await completeUnit();
      const rival = new pg.Client({ connectionString: database.url });
      await rival.connect();
      try {
        await rival.query('begin');
        await rival.query('select id from users for update');
        const replies = [buy('bone-caminhada'), buy('oculos-redondos')];
        await vi.waitFor(
          async () => {
            const { rows: waiting } = await rival.query(
              "select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
            );
            expect(waiting).toHaveLength(2);
          },
          { timeout: 15_000, interval: 100 },
        );
        await rival.query('commit');
        expect((await Promise.all(replies)).map((r) => r.status).sort()).toEqual([200, 409]);
      } finally {
        await rival.end();
      }
    },
  );
});

describe('privacidade e conta', () => {
  it('não põe o nome do filhote em log nem o mostra a outra pessoa', async () => {
    const lines: string[] = [];
    const logged = await beside({
      catalog,
      logStream: { write: (line) => void lines.push(line) },
    });
    try {
      await complete(first);
      const send = (name: string) =>
        logged.request('PUT', '/flui/name', { body: command({ name }), cookie });
      expect((await send('Segredinho')).status).toBe(200);
      expect((await send('Segredinho123')).status).toBe(400);
      await logged.request('PUT', '/flui/name?name=Segredinho', { body: { name: 'x' }, cookie });
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.join('')).not.toContain('Segredinho');
    } finally {
      await logged.close();
    }
    const other = (await t.register('bia@example.com')).cookie!;
    expect(await flui(other)).toMatchObject({ name: null, xp: 0 });
    expect(await progress('en', other)).toMatchObject({ completedLessonIds: [] });
  });

  it('exporta tudo e apaga tudo com a conta', async () => {
    await completeUnit();
    await put('/flui/name', command({ name: 'Pipoca' }));
    await put('/progress/weekly-goal', { course: 'en', days: 4 });
    const data = accountExportResponseSchema.parse((await get('/account/export')).body);
    expect(data.events).toHaveLength(5);
    expect(JSON.stringify(data.events)).toContain('Pipoca');
    expect(data.studyDays).toHaveLength(1);
    expect(data.weeklyGoals).toEqual([{ course: 'en', days: 4 }]);
    expect(data.reviewCards.length).toBeGreaterThan(0);
    expect(data.timeZone).toBe('America/Sao_Paulo');

    const reply = await t.request('DELETE', '/account', {
      body: { password: 'senha-segura-1' },
      cookie,
    });
    expect(reply.status).toBe(204);
    for (const table of ['events', 'review_cards', 'weekly_goals', 'study_profiles']) {
      expect(await rows(table), table).toEqual([]);
    }
  });
});

describe('ninguém enche o banco nem ocupa a API sozinho', () => {
  const wear = () => ({ kind: 'wear', ...command({ category: 'pescoco', itemId: null }) });

  it('tirar a roupa que não está vestida é aceito e não grava nada', async () => {
    const results = await sync([wear(), wear(), wear()]);
    expect(results.map((result) => result.status)).toEqual(['applied', 'applied', 'applied']);
    expect(await rows('events')).toHaveLength(0);
  });

  it('recusa os comandos que passam do teto do lote e aceita o estudo', async () => {
    const commands = Array.from({ length: commandsPerBatch + 5 }, wear);
    const results = await sync([...commands, { kind: 'lessonCompleted', ...done(first, at(1)) }]);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(5);
    expect(results.at(-1)!.status).toBe('applied');
  });

  it('para no teto do dia sem perder o evento e volta no dia seguinte', async () => {
    const recordedAt = new Date();
    const saved = done(first);
    expect((await post('/progress/lessons', saved)).status).toBe(200);
    // Sobra um lugar: um cabe, dois não.
    const full = Array.from({ length: eventsPerDay - 2 }, () => ({
      userId: owner,
      eventId: randomUUID(),
      kind: 'answer',
      recordedAt,
    }));
    for (let i = 0; i < full.length; i += 1000) {
      await t.db.orm.insert(eventRows).values(full.slice(i, i + 1000));
    }
    const late = done(first);
    const headers = { 'x-fluengo-expected-user': owner };
    const send = (...lessons: object[]) =>
      t.request('POST', '/progress/sync', {
        body: { events: lessons.map((lesson) => ({ kind: 'lessonCompleted', ...lesson })) },
        cookie,
        headers,
      });
    const status = async (...lessons: object[]) =>
      syncResponseSchema
        .parse((await send(...lessons)).body)
        .results.map((result) => result.status);
    expect(code(await send(late, done(first)))).toEqual([429, 'RATE_LIMITED']);
    expect(await status(saved, done(first))).toEqual(['duplicate', 'applied']);
    // No teto, o reenvio do que já foi gravado ainda é confirmado.
    expect(await status(saved)).toEqual(['duplicate']);
    expect(code(await send(late))).toEqual([429, 'RATE_LIMITED']);
    expect(code(await post('/progress/lessons', late))).toEqual([429, 'RATE_LIMITED']);
    t.advance(DAY + 60);
    expect(await status(late)).toEqual(['applied']);
  });

  it('limita as leituras de uma pessoa sem atingir outra', async () => {
    const b = await t.register('outra@example.com');
    let refused = 0;
    // Folga para o minuto virar no meio do teste.
    for (let i = 0; i < readsPerMinute * 2 + 1; i++) {
      if ((await get('/flui')).status === 429) refused++;
    }
    expect(refused).toBeGreaterThan(0);
    expect((await get('/flui', b.cookie!)).status).toBe(200);
  });
});

it('GET /streak valida o dia e exige identidade', async () => {
  expect((await get('/streak?day=2024-02-29')).body).toEqual({ streak: 0 });
  expect((await get('/streak?day=2024-02-29&completed=1')).body).toEqual({ streak: 1 });
  expect((await get('/streak?day=2023-02-29')).status).toBe(400);
  expect((await get('/streak?day=2024-02-29', '')).status).toBe(401);
});

it('conta dias gravados e inclui hoje uma vez, sem alterar o hist?rico', async () => {
  const instant = at(-DAY);
  const day = localDay(instant, 'America/Sao_Paulo');
  await complete(first, instant);
  const route = '/streak?day=' + day;
  expect((await get(route)).body).toEqual({ streak: 1 });
  expect((await get(route + '&completed=1')).body).toEqual({ streak: 1 });
  const next = '/streak?day=' + addDays(day, 1);
  expect((await get(next + '&completed=1')).body).toEqual({ streak: 2 });
  expect((await get(next)).body).toEqual({ streak: 0 });
});
