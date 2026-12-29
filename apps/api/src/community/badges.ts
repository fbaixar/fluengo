// Fecha as semanas terminadas e grava os selos uma vez só, mesmo com dois processos.
import type { CommunityLanguage } from '@fluengo/contracts';
import { addDays, communityWeek, podium, weekOf, weekStart } from '@fluengo/learning';
import { asc, isNotNull, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import { badges, closedWeeks, events, posts, profiles } from '../db/schema.ts';
import { standingsForWeek } from './ranking.ts';

const languages: readonly CommunityLanguage[] = ['en', 'es', 'pt'];
const offsetMs = 3 * 60 * 60 * 1000;
const graceMs = 10 * 60 * 1000;

const weekOfInstant = (instant: Date) =>
  weekStart(new Date(instant.getTime() - offsetMs).toISOString().slice(0, 10));

const rowsOf = <T>(result: unknown) => (result as unknown as { rows: T[] }).rows;

type TallyRow = { helper_id: string; language: CommunityLanguage; total: number };

function winnersByLanguage(rows: readonly TallyRow[]) {
  const byLanguage = new Map<CommunityLanguage, TallyRow[]>();
  for (const row of rows) {
    const list = byLanguage.get(row.language) ?? [];
    list.push({ ...row, total: Number(row.total) });
    byLanguage.set(row.language, list);
  }
  const winners: { userId: string; language: CommunityLanguage }[] = [];
  for (const [language, list] of byLanguage) {
    const top = Math.max(...list.map((row) => row.total));
    if (top <= 0) continue;
    for (const row of list) {
      if (row.total === top) winners.push({ userId: row.helper_id, language });
    }
  }
  return winners;
}

async function oldestActivity(tx: Orm) {
  const [event] = await tx
    .select({ at: events.recordedAt })
    .from(events)
    .where(isNotNull(events.recordedAt))
    .orderBy(asc(events.recordedAt))
    .limit(1);
  const [post] = await tx
    .select({ at: posts.createdAt })
    .from(posts)
    .orderBy(asc(posts.createdAt))
    .limit(1);
  const [helped] = await tx
    .select({ at: posts.helpedAt })
    .from(posts)
    .where(isNotNull(posts.helpedAt))
    .orderBy(asc(posts.helpedAt))
    .limit(1);
  const dates = [event?.at, post?.at, helped?.at]
    .filter((value): value is Date => value !== null && value !== undefined)
    .map((value) => new Date(value));
  if (dates.length === 0) return undefined;
  return dates.reduce((first, value) => (value.getTime() < first.getTime() ? value : first));
}

async function award(tx: Orm, week: string) {
  const { startsAt, endsAt } = weekOf(week);
  const rows: (typeof badges.$inferInsert)[] = [];

  for (const language of languages) {
    const ranked = await standingsForWeek(tx, week, language);
    for (const [index, entry] of ranked.slice(0, 3).entries()) {
      const kind = podium[index];
      if (kind) rows.push({ userId: entry.userId, week, kind, language });
    }
  }

  const since = startsAt.toISOString();
  const until = endsAt.toISOString();
  const languageCase = sql`case a.course
    when 'en' then 'en'
    when 'en-es' then 'en'
    when 'es-CO' then 'es'
    else 'pt'
  end`;
  const teacher = rowsOf<TallyRow>(
    await tx.execute(sql`
      with helped as (
        select a.user_id as helper_id,
               ${languageCase} as language,
               q.user_id as asker_id
        from ${posts} a
        join ${posts} q on q.id = a.question_id
        join ${profiles} p on p.user_id = a.user_id and p.community = true
        where a.question_id is not null
          and a.helped_at is not null
          and a.helped_at >= ${since}::timestamptz
          and a.helped_at < ${until}::timestamptz
          and a.user_id <> q.user_id
      )
      select helper_id, language, count(distinct asker_id)::int as total
      from helped
      group by helper_id, language
    `),
  );
  for (const winner of winnersByLanguage(teacher))
    rows.push({ userId: winner.userId, week, kind: 'teacher', language: winner.language });

  const helper = rowsOf<TallyRow>(
    await tx.execute(sql`
      with answers as (
        select a.user_id as helper_id,
               ${languageCase} as language,
               a.question_id
        from ${posts} a
        join ${posts} q on q.id = a.question_id
        join ${profiles} p on p.user_id = a.user_id and p.community = true
        where a.question_id is not null
          and a.created_at >= ${since}::timestamptz
          and a.created_at < ${until}::timestamptz
          and a.user_id <> q.user_id
      )
      select helper_id, language, count(distinct question_id)::int as total
      from answers
      group by helper_id, language
    `),
  );
  for (const winner of winnersByLanguage(helper))
    rows.push({ userId: winner.userId, week, kind: 'helper', language: winner.language });

  const fullWeek = rowsOf<{ user_id: string }>(
    await tx.execute(sql`
      select e.user_id
      from ${events} e
      join ${profiles} p on p.user_id = e.user_id and p.community = true
      where e.recorded_at >= ${since}::timestamptz
        and e.recorded_at < ${until}::timestamptz
        and e.entry->>'kind' in ('lesson', 'review', 'story')
      group by e.user_id
      having count(
        distinct to_char((e.recorded_at - interval '3 hours') at time zone 'UTC', 'YYYY-MM-DD')
      ) >= 7
    `),
  );
  for (const row of fullWeek)
    rows.push({ userId: row.user_id, week, kind: 'full-week', language: '' });

  if (rows.length > 0) await tx.insert(badges).values(rows).onConflictDoNothing();
}

export async function closeWeeks(db: Orm, now: () => Date) {
  const closedAt = now();
  // Folga para o que foi marcado no último instante terminar de gravar antes do fechamento.
  const current = communityWeek(new Date(closedAt.getTime() - graceMs));
  const work = async (tx: Orm) => {
    // A trava vem antes da primeira leitura: o segundo processo espera e já vê a semana fechada.
    await tx.execute(sql`lock table ${closedWeeks} in share row exclusive mode`);
    const oldest = await oldestActivity(tx);
    if (!oldest) return;
    const closed = new Set(
      (await tx.select({ week: closedWeeks.week }).from(closedWeeks)).map((row) => row.week),
    );
    for (let week = weekOfInstant(oldest); week < current.week; week = addDays(week, 7)) {
      if (closed.has(week)) continue;
      // Quem consegue inserir a semana fecha; o outro processo cai no conflito e não duplica.
      const claimed = await tx
        .insert(closedWeeks)
        .values({ week, closedAt })
        .onConflictDoNothing()
        .returning({ week: closedWeeks.week });
      if (claimed.length > 0) await award(tx, week);
    }
  };
  // Uma foto só do banco: quem desliga a participação no meio não recebe metade dos selos.
  await db.transaction(work, { isolationLevel: 'repeatable read' });
}
