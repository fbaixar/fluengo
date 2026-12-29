import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { emptyCatalog } from './catalog.ts';
import { events, users } from './db/schema.ts';
import { createProgress } from './progress/store.ts';
import { createTestDatabase } from './testing.ts';

it('paga a ajuda uma vez, mesmo com o id da resposta igual ao de outro evento', async () => {
  const database = await createTestDatabase();
  const db = await database.open();
  try {
    await db.migrate();
    const at = new Date('2026-12-29T12:00:00Z');
    const progress = createProgress(db.orm, emptyCatalog(), () => at);
    const userId = randomUUID();
    const answerId = randomUUID();
    await db.orm.insert(users).values({ id: userId, email: 'ana@example.com', passwordHash: 'x' });
    await db.orm.insert(events).values({ userId, eventId: answerId, kind: 'answer' });
    const help = () =>
      db.orm.transaction((tx) =>
        progress.help(tx, userId, { answerId, course: 'en', samePersonThisWeek: 0, at }),
      );
    expect(await help()).toBe(5);
    expect(await help()).toBe(5);
    const rows = await db.orm.select().from(events).where(eq(events.kind, 'help'));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.recordedAt).toEqual(at);
    expect(await progress.flui(userId)).toMatchObject({ xp: 5, seeds: 2 });
  } finally {
    await db.close();
    await database.drop();
  }
});
