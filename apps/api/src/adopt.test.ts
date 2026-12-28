// A passagem do visitante para a conta com histórico grande: trabalho, não relógio.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { recordStudy, shopCatalog } from '@fluengo/learning';
import type { LedgerEntry } from '@fluengo/contracts';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import type { Orm } from './db/client.ts';
import { events, users } from './db/schema.ts';
import { createProgress } from './progress/store.ts';
import { startTestApp, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const units = catalog.course('en')!.body.units.map((u) => ({
  id: u.id,
  course: 'en' as const,
  lessons: u.lessons.map((l) => l.id),
}));
const lessonIds = units.flatMap((u) => u.lessons);
const timeZone = 'America/Sao_Paulo';
const size = 300;

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp({ catalog });
});
afterAll(async () => {
  await t.close();
});

it('passa um histórico grande com poucas consultas, sem prender o processo', async () => {
  const guestId = randomUUID();
  const userId = randomUUID();
  await t.db.orm
    .insert(users)
    .values([{ id: guestId }, { id: userId, email: 'ana@example.com', passwordHash: 'x' }]);
  const start = Date.now() - size * 3_600_000;
  const history = Array.from({ length: size }, (_, i) => {
    const eventId = randomUUID();
    const occurredAt = new Date(start + i * 3_600_000).toISOString();
    return { eventId, occurredAt, lessonId: lessonIds[i % lessonIds.length]! };
  });
  await t.db.orm.insert(events).values(
    history.map(({ eventId, occurredAt, lessonId }) => ({
      userId: guestId,
      eventId,
      kind: 'lessonCompleted',
      timeZone,
      receipt: { xpAwarded: 0 },
      entry: {
        kind: 'lesson' as const,
        eventId,
        occurredAt,
        day: occurredAt.slice(0, 10),
        course: 'en' as const,
        lessonId,
        xp: 0,
        seeds: 0,
        stage: 'filhote' as const,
        grants: [],
        milestones: [],
      },
    })),
  );
  // O mesmo motor, um evento por vez: é o resultado que a passagem tem de dar.
  let expected: LedgerEntry[] = [];
  for (const { eventId, occurredAt, lessonId } of history) {
    const event = { kind: 'lesson', eventId, occurredAt, lessonId, course: 'en' } as const;
    const result = recordStudy(expected, event, { timeZone, units, items: shopCatalog });
    if (result.ok) expected = result.ledger;
  }

  const progress = createProgress(t.db.orm, catalog, () => new Date());
  let queries = 0;
  const counting = (tx: Orm) =>
    new Proxy(tx, {
      get(target, property) {
        if (['select', 'insert', 'update', 'delete'].includes(String(property))) queries++;
        const value = Reflect.get(target, property) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  const formatters = vi.spyOn(Intl, 'DateTimeFormat');
  let turns = 0;
  let running = true;
  const tick = () => {
    turns++;
    if (running) setImmediate(tick);
  };
  setImmediate(tick);
  await t.db.orm.transaction((tx) => progress.adopt(counting(tx), guestId, userId));
  running = false;
  const built = formatters.mock.calls.length;
  formatters.mockRestore();

  expect(queries).toBeLessThan(25);
  // Um por evento é do próprio motor (`recordStudy`); antes eram milhares.
  expect(built).toBeLessThan(3 * size);
  expect(turns).toBeGreaterThanOrEqual(size / 50);
  const stored = await t.db.orm
    .select()
    .from(events)
    .where(eq(events.userId, userId))
    .orderBy(asc(events.seq));
  expect(stored.map((row) => row.entry)).toEqual(expected);
});
