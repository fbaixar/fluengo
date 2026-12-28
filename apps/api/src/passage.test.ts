// Concorrência da passagem em PostgreSQL real. O PGlite tem uma só conexão: isto só roda no CI.
// Um rival segura a linha do visitante, o que para a passagem no meio; o resto chega enquanto isso.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { visitHeader } from '@fluengo/contracts';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { createTestDatabase, startTestApp, type TestApp, type TestDatabase } from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const [first, second] = catalog.course('en')!.body.units[0]!.lessons.map((lesson) => lesson.id) as [
  string,
  string,
];
const password = 'senha-segura-1';
const done = (lessonId: string) => ({
  eventId: randomUUID(),
  lessonId,
  lessonVersion: catalog.lesson(lessonId)!.body.version,
  occurredAt: new Date().toISOString(),
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('passagem do visitante sob concorrência', () => {
  let database: TestDatabase;
  let t: TestApp;
  let rival: pg.Client;
  /** Fora de transação: dentro de uma, `pg_stat_activity` não se atualiza. */
  let watcher: pg.Client;
  let device: { cookie: string; visit: string };

  beforeAll(async () => {
    database = await createTestDatabase();
    t = await startTestApp({ database, catalog });
  });
  afterAll(async () => {
    await t?.close();
    await database?.drop();
  });
  beforeEach(async () => {
    await t.reset();
    rival = new pg.Client({ connectionString: database.url });
    watcher = new pg.Client({ connectionString: database.url });
    await rival.connect();
    await watcher.connect();
    const reply = await t.request('POST', '/device/registration', {
      body: { client: 'web', appVersion: '1.0.0', locale: 'pt-BR' },
    });
    device = { cookie: reply.cookie!, visit: reply.body.visit };
    expect((await asGuest(done(first))).status).toBe(200);
  });
  afterEach(async () => {
    await rival.end();
    await watcher.end();
  });

  const asGuest = (body: ReturnType<typeof done>) =>
    t.request('POST', '/progress/lessons', {
      body,
      cookie: device.cookie,
      headers: { 'x-fluengo-expected-user': 'guest', [visitHeader]: device.visit },
    });
  const enter = (email: string) =>
    t.request('POST', '/session', {
      body: { email, password, client: 'web' },
      cookie: device.cookie,
    });
  /** Cria a conta sem o aparelho e devolve o cookie da sessão. */
  const account = async (email: string) => (await t.register(email)).cookie!;
  const summary = async (session: string) =>
    (await t.request('GET', '/progress/summary', { cookie: session })).body;
  const completed = async (session: string) =>
    (await summary(session)).courses.find((c: { course: string }) => c.course === 'en')
      .completedLessonIds as string[];
  const rows = async (table: string) => (await t.db.dump())[table]!;

  async function hold() {
    await rival.query('begin');
    await rival.query('select 1 from users where id = (select guest_id from devices) for update');
  }
  const release = () => rival.query('commit');
  const waiting = (count: number) =>
    vi.waitFor(
      async () => {
        const found = await watcher.query(
          "select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
        );
        expect(found.rows).toHaveLength(count);
      },
      { timeout: 20_000, interval: 100 },
    );

  it('evento chegando durante a passagem fica com quem está entrando', async () => {
    await account('ana@example.com');
    await hold();
    const entered = enter('ana@example.com');
    await waiting(1);
    const late = done(second);
    const written = asGuest(late);
    await waiting(2);
    await release();

    const session = (await entered).cookie!;
    const reply = await written;
    // Chegou antes da passagem, foi junto; chegou depois, é recusado e a conta o manda.
    if (reply.status !== 200) {
      expect([reply.status, reply.body.error.code]).toEqual([409, 'ACCOUNT_CHANGED']);
      const resent = await t.request('POST', '/progress/lessons', {
        body: late,
        cookie: session,
        headers: { [visitHeader]: device.visit },
      });
      expect(resent.status).toBe(200);
    }
    expect((await completed(session)).sort()).toEqual([first, second].sort());
    const [guest] = await rows('devices');
    const left = (await rows('events')).filter((e) => e.user_id === guest!.guest_id);
    expect(left.every((e) => e.claimed)).toBe(true);
  });

  it('duas entradas ao mesmo tempo: o progresso vai para uma conta só', async () => {
    await account('ana@example.com');
    await account('bia@example.com');
    await hold();
    const ana = enter('ana@example.com');
    await waiting(1);
    const bia = enter('bia@example.com');
    await waiting(2);
    await release();

    const replies = await Promise.all([ana, bia]);
    expect(replies.map((reply) => reply.status)).toEqual([200, 200]);
    expect(await completed(replies[0]!.cookie!)).toEqual([first]);
    expect(await completed(replies[1]!.cookie!)).toEqual([]);
    expect((await rows('sessions')).filter((s) => s.device_id !== null)).toHaveLength(1);
    expect(await rows('claimed_visits')).toHaveLength(2);
  });

  it('excluir a conta no meio da passagem não deixa sobra nem erro', async () => {
    const other = await account('ana@example.com');
    await hold();
    const entered = enter('ana@example.com');
    await waiting(1);
    const gone = t.request('DELETE', '/account', { body: { password }, cookie: other });
    await waiting(2);
    await release();

    expect((await entered).status).toBe(200);
    expect((await gone).status).toBe(204);
    for (const table of ['users', 'devices', 'sessions', 'events', 'review_cards'])
      expect(await rows(table)).toHaveLength(0);
    expect((await rows('claimed_visits')).map((row) => row.user_id)).toEqual([null]);
  });

  it('excluir o aparelho no meio da passagem não perde o que passou', async () => {
    await account('ana@example.com');
    await hold();
    const entered = enter('ana@example.com');
    await waiting(1);
    const gone = t.request('DELETE', '/device', { cookie: device.cookie });
    await waiting(2);
    await release();

    const reply = await entered;
    expect(reply.status).toBe(200);
    expect((await gone).status).toBe(204);
    expect(await completed(reply.cookie!)).toEqual([first]);
    expect(await rows('devices')).toHaveLength(0);
    expect(await rows('users')).toHaveLength(1);
  });
});
