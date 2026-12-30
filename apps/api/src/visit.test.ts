// A visita: o período de visitante entre duas entradas. Ver `docs/dispositivos.md`.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { deviceRegistrationResponseSchema, visitHeader } from '@fluengo/contracts';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { devices, events } from './db/schema.ts';
import { guestEvents } from './progress/store.ts';
import { startTestApp, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const lessonId = catalog.course('en')!.body.units[0]!.lessons[0]!.id;
const DAY = 86_400;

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

const done = () => ({
  eventId: randomUUID(),
  lessonId,
  lessonVersion: catalog.lesson(lessonId)!.body.version,
  occurredAt: new Date().toISOString(),
});
const code = (reply: { status: number; body: { error?: { code: string } } }) => [
  reply.status,
  reply.body?.error?.code,
];
const open = async (cookie?: string) => {
  const reply = await t.request('POST', '/device/registration', {
    body: { client: 'web', appVersion: '1.0.0', locale: 'pt-BR' },
    cookie,
  });
  expect(reply.status).toBe(200);
  const { visit } = deviceRegistrationResponseSchema.parse(reply.body);
  return { install: reply.cookie!, visit };
};
const guest = (visit: string | undefined) => ({
  'x-fluengo-expected-user': 'guest',
  ...(visit && { [visitHeader]: visit }),
});
const asGuest = (install: string, visit: string | undefined, body = done()) =>
  t.request('POST', '/progress/lessons', { body, cookie: install, headers: guest(visit) });
const asAccount = (session: string, visit: string, body = done()) =>
  t.request('POST', '/progress/lessons', {
    body,
    cookie: session,
    headers: { [visitHeader]: visit },
  });
const enter = async (email: string, install: string) => {
  const reply = await t.request('POST', '/session', {
    body: { email, password: 'senha-segura-1', client: 'web' },
    cookie: install,
  });
  expect(reply.status).toBe(200);
  return reply.cookie!;
};
const leave = (session: string) => t.request('DELETE', '/session', { cookie: session });
const account = async (email: string) => leave((await t.register(email)).cookie!);
const xp = async (cookie: string, headers: Record<string, string> = {}) =>
  (await t.request('GET', '/progress/summary', { cookie, headers })).body.xp as number;
const guestXp = (install: string) => xp(install, guest(undefined));
const rows = async (table: string) => (await t.db.dump())[table]!;

it('a visita se mantém até alguém entrar, e não muda enquanto a conta segue ligada', async () => {
  await account('ana@example.com');
  const before = await open();
  expect((await open(before.install)).visit).toBe(before.visit);
  const session = await enter('ana@example.com', before.install);
  const after = await open(`${before.install}; ${session}`);
  expect(after.visit).not.toBe(before.visit);
  expect((await open(`${before.install}; ${session}`)).visit).toBe(after.visit);
});

it('escrita de visitante sem visita, ou com a errada, não grava nada', async () => {
  const { install } = await open();
  expect(code(await asGuest(install, undefined))).toEqual([400, 'VALIDATION_FAILED']);
  expect(code(await asGuest(install, randomUUID()))).toEqual([409, 'ACCOUNT_CHANGED']);
  const goal = await t.request('PUT', '/progress/weekly-goal', {
    body: { course: 'en', days: 5 },
    cookie: install,
    headers: guest(randomUUID()),
  });
  expect(goal.status).toBe(409);
  expect(await rows('events')).toHaveLength(0);
  expect(await rows('weekly_goals')).toHaveLength(0);
});

it('o que chega atrasado fica com quem entrou, nunca com a conta seguinte', async () => {
  await account('ana@example.com');
  await account('bia@example.com');
  const { install, visit } = await open();
  const ana = await enter('ana@example.com', install);
  const late = done();
  // O pedido saiu antes da entrada, sem sessão, e só chega agora.
  expect(code(await asGuest(install, visit, late))).toEqual([409, 'ACCOUNT_CHANGED']);
  await leave(ana);
  const bia = await enter('bia@example.com', install);
  expect(await xp(bia)).toBe(0);
  expect(code(await asAccount(bia, visit!, late))).toEqual([409, 'ACCOUNT_CHANGED']);
  expect(await xp(bia)).toBe(0);
  await leave(bia);

  const again = await enter('ana@example.com', install);
  expect((await asAccount(again, visit!, late)).status).toBe(200);
  expect(await xp(again)).toBe(20);
});

it('o que um novo visitante faz depois da saída não vai para a conta que saiu', async () => {
  await account('ana@example.com');
  const first = await open();
  const ana = await enter('ana@example.com', first.install);
  const { visit } = await open(`${first.install}; ${ana}`);
  await leave(ana);
  expect((await asGuest(first.install, visit)).status).toBe(200);
  expect(await guestXp(first.install)).toBe(20);
  // Outra entrada de Ana em outro lugar não vê nada disso.
  const elsewhere = await t.request('POST', '/session', {
    body: { email: 'ana@example.com', password: 'senha-segura-1', client: 'web' },
  });
  expect(await xp(elsewhere.cookie!)).toBe(0);
});

it('a visita de uma conta excluída não serve para mais ninguém', async () => {
  await account('ana@example.com');
  await account('bia@example.com');
  const { install, visit } = await open();
  const ana = await enter('ana@example.com', install);
  const gone = await t.request('DELETE', '/account', {
    body: { password: 'senha-segura-1' },
    cookie: ana,
  });
  expect(gone.status).toBe(204);
  const next = await open();
  const bia = await enter('bia@example.com', next.install);
  expect(code(await asAccount(bia, visit!))).toEqual([409, 'ACCOUNT_CHANGED']);
});

it('a marca da visita passada é apagada depois do prazo de inatividade', async () => {
  await account('ana@example.com');
  const { install } = await open();
  await enter('ana@example.com', install);
  t.advance(179 * DAY);
  await t.purge();
  expect(await rows('claimed_visits')).toHaveLength(1);
  t.advance(2 * DAY);
  await t.purge();
  expect(await rows('claimed_visits')).toHaveLength(0);
});

const courseLessons = (course: 'en' | 'es-CO') =>
  catalog.course(course)!.body.units.flatMap((unit) => unit.lessons.map(({ id }) => id));
const lessonDone = (id: string) => ({
  ...done(),
  lessonId: id,
  lessonVersion: catalog.lesson(id)!.body.version,
});

it('sem conta, só as duas primeiras lições de cada curso contam', async () => {
  const { install, visit } = await open();
  for (const course of ['en', 'es-CO'] as const) {
    const [first, second, third] = courseLessons(course);
    expect((await asGuest(install, visit, lessonDone(first!))).status).toBe(200);
    expect((await asGuest(install, visit, lessonDone(second!))).status).toBe(200);
    expect(code(await asGuest(install, visit, lessonDone(third!)))).toEqual([
      403,
      'ACCOUNT_REQUIRED',
    ]);
  }
  expect(await guestXp(install)).toBe(80);
});

it('no lote do visitante, a recusa de uma lição não perde as outras, e a conta aceita tudo', async () => {
  await account('ana@example.com');
  const { install, visit } = await open();
  const [first, , third] = courseLessons('en');
  const story = {
    kind: 'story',
    eventId: randomUUID(),
    course: 'en',
    storyId: catalog.stories('en')!.body.stories[0]!.id,
    occurredAt: new Date().toISOString(),
  };
  const lessons = [first!, third!].map((id) => ({ kind: 'lessonCompleted', ...lessonDone(id) }));
  const sync = (extra: object, cookie: string, headers: Record<string, string>) =>
    t.request('POST', '/progress/sync', {
      body: { ...extra, events: [...lessons, story] },
      cookie,
      headers,
    });
  const refused = await sync({}, install, guest(visit));
  expect(
    refused.body.results.map((r: { status: string; code?: string }) => r.code ?? r.status),
  ).toEqual(['applied', 'ACCOUNT_REQUIRED', 'ACCOUNT_REQUIRED']);
  // O que ficou no aparelho sobe com a conta, mesmo além das lições abertas.
  const ana = await enter('ana@example.com', install);
  const id = (await t.request('GET', '/session', { cookie: ana })).body.user.id as string;
  const accepted = await sync({ guest: true }, ana, {
    'x-fluengo-expected-user': id,
    [visitHeader]: visit!,
  });
  expect(accepted.body.results.map((r: { status: string }) => r.status)).toEqual([
    'duplicate',
    'applied',
    'applied',
  ]);
});

it('revisão e história pedem conta; o nome do filhote, não', async () => {
  const { install, visit } = await open();
  const send = (method: string, path: string, body: object) =>
    t.request(method, path, { body, cookie: install, headers: guest(visit) });
  const base = () => ({ eventId: randomUUID(), occurredAt: new Date().toISOString() });
  const review = await send('POST', '/review/answers', { ...base(), itemId: 'hello', text: 'x' });
  expect(code(review)).toEqual([403, 'ACCOUNT_REQUIRED']);
  await asGuest(install, visit);
  expect((await send('PUT', '/flui/name', { ...base(), name: 'Bia' })).status).toBe(200);
});

it('o visitante para no teto dele, e o que já foi para uma conta não ocupa lugar', async () => {
  await account('ana@example.com');
  const { install, visit } = await open();
  expect((await asGuest(install, visit)).status).toBe(200);
  const [device] = await t.db.orm.select().from(devices);
  await t.db.orm.insert(events).values(
    Array.from({ length: guestEvents - 1 }, () => ({
      userId: device!.guestId,
      eventId: randomUUID(),
      kind: 'answer',
      recordedAt: new Date(),
    })),
  );
  expect(code(await asGuest(install, visit))).toEqual([403, 'ACCOUNT_REQUIRED']);
  await leave(await enter('ana@example.com', install));
  const next = await open(install);
  expect((await asGuest(install, next.visit)).status).toBe(200);
});
