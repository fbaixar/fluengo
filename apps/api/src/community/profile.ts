// Apoio provisório da comunidade: a tarefa do perfil substitui este arquivo inteiro.
import { randomInt } from 'node:crypto';
import type { LearnerLocale, Person } from '@fluengo/contracts';
import { fluiDisplayName } from '@fluengo/learning';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import { events, profiles } from '../db/schema.ts';

const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function createProfiles(db: Orm, now: () => Date) {
  // A versão completa usa o banco e o relógio; aqui basta o que as dúvidas pedem.
  void db;
  void now;

  async function ensure(tx: Orm, userId: string): Promise<void> {
    const [found] = await tx
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(eq(profiles.userId, userId));
    if (found) return;
    for (;;) {
      const publicId =
        'FL-' + Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
      const inserted = await tx
        .insert(profiles)
        .values({ userId, publicId })
        .onConflictDoNothing()
        .returning({ userId: profiles.userId });
      if (inserted.length > 0) return;
      const [again] = await tx
        .select({ userId: profiles.userId })
        .from(profiles)
        .where(eq(profiles.userId, userId));
      if (again) return;
    }
  }

  async function people(tx: Orm, userIds: string[], locale: LearnerLocale) {
    if (userIds.length === 0) return new Map<string, Person>();
    const rows = await tx
      .select({
        userId: profiles.userId,
        publicId: profiles.publicId,
        country: profiles.country,
      })
      .from(profiles)
      .where(and(inArray(profiles.userId, userIds), eq(profiles.community, true)));
    if (rows.length === 0) return new Map<string, Person>();
    const names = await tx
      .select({ userId: events.userId, entry: events.entry })
      .from(events)
      .where(
        and(
          inArray(
            events.userId,
            rows.map((row) => row.userId),
          ),
          eq(events.kind, 'name'),
        ),
      )
      .orderBy(asc(events.seq));
    const latest = new Map<string, string>();
    for (const row of names) {
      const entry = row.entry as { name?: string } | null;
      if (entry?.name) latest.set(row.userId, entry.name);
    }
    return new Map(
      rows.map((row) => {
        const name = latest.get(row.userId);
        return [
          row.userId,
          {
            publicId: row.publicId,
            fluiName: name ? fluiDisplayName(name, locale) : null,
            initial: name ? [...name][0]!.toLocaleUpperCase('pt-BR') : 'F',
            country: row.country,
            badges: [],
          },
        ];
      }),
    );
  }

  return { ensure, people };
}
