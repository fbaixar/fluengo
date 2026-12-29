// Ranking da semana por idioma: o SQL agrupa por pessoa e por dia de Brasília; as regras de teto
// e desempate são as de `@fluengo/learning`.
import type { CommunityLanguage, LearnerLocale, RankingResponse } from '@fluengo/contracts';
import {
  addDays,
  communityWeek,
  coursesOf,
  learningConfig,
  rankedXp,
  standings,
  weekOf,
  type Standing,
} from '@fluengo/learning';
import { eq, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import { profiles } from '../db/schema.ts';
import type { Profiles } from './profile.ts';

export interface RankingQuery {
  language: CommunityLanguage;
  week: 'current' | 'last';
}

interface DailyRow {
  user_id: string;
  xp: number;
  reached_at: number;
}

/** Classificação de uma semana fechada ou em curso, já sem quem não participa. */
export async function standingsForWeek(
  db: Orm,
  week: string,
  language: CommunityLanguage,
): Promise<Standing[]> {
  const { startsAt, endsAt } = weekOf(week);
  const courses = coursesOf(language);
  const cap = learningConfig.community.rankedXpPerDay;
  const result = await db.execute(sql`
    with scoring as (
      select e.user_id,
             to_char((e.recorded_at - interval '3 hours') at time zone 'UTC', 'YYYY-MM-DD') as day,
             (e.entry->>'xp')::int as xp,
             e.recorded_at,
             e.seq
      from events e
      join profiles p on p.user_id = e.user_id and p.community = true
      where e.recorded_at >= ${startsAt.toISOString()}::timestamptz
        and e.recorded_at < ${endsAt.toISOString()}::timestamptz
        and e.entry->>'kind' in ('lesson', 'review', 'story', 'help')
        and e.entry->>'course' in (${sql.join(
          courses.map((course) => sql`${course}`),
          sql`, `,
        )})
    ),
    ordered as (
      select user_id, day, xp, recorded_at,
             sum(xp) over (
               partition by user_id, day
               order by recorded_at, seq
               rows between unbounded preceding and current row
             ) as running
      from scoring
    ),
    daily as (
      select user_id,
             sum(xp)::int as xp,
             coalesce(
               max(extract(epoch from recorded_at)) filter (
                 where xp > 0 and running - xp < ${cap}::bigint
               ),
               0
             )::float8 as reached_at
      from ordered
      group by user_id, day
      having sum(xp) > 0
    )
    select user_id, xp, reached_at from daily
  `);
  const rows = (result as unknown as { rows: DailyRow[] }).rows;
  const byUser = new Map<string, { daily: number[]; reachedAt: number }>();
  for (const row of rows) {
    const entry = byUser.get(row.user_id) ?? { daily: [], reachedAt: 0 };
    entry.daily.push(Number(row.xp));
    entry.reachedAt = Math.max(entry.reachedAt, Number(row.reached_at));
    byUser.set(row.user_id, entry);
  }
  return standings(
    [...byUser].map(([userId, entry]) => ({
      userId,
      score: rankedXp(entry.daily),
      reachedAt: entry.reachedAt,
    })),
  );
}

export function createRanking(db: Orm, profilesStore: Profiles, now: () => Date) {
  return {
    async week(
      userId: string,
      query: RankingQuery,
      locale: LearnerLocale = 'pt-BR',
    ): Promise<RankingResponse> {
      const current = communityWeek(now());
      const selected = query.week === 'last' ? weekOf(addDays(current.week, -7)) : current;
      // Classificação e perfis na mesma foto do banco: as posições não pulam.
      const read = async (tx: Orm): Promise<RankingResponse> => {
        const ranked = await standingsForWeek(tx, selected.week, query.language);
        const [mine] = await tx
          .select({ community: profiles.community })
          .from(profiles)
          .where(eq(profiles.userId, userId));
        const participating = mine?.community === true;
        const top = ranked.slice(0, 50);
        const people = await profilesStore.people(
          tx,
          top.map((entry) => entry.userId),
          locale,
        );
        const entries = top.flatMap((entry, index) => {
          const person = people.get(entry.userId);
          return person
            ? [{ position: index + 1, xp: entry.score, person, me: entry.userId === userId }]
            : [];
        });
        const place = participating ? ranked.findIndex((entry) => entry.userId === userId) : -1;
        return {
          language: query.language,
          week: selected.week,
          weekNumber: selected.weekNumber,
          endsAt: selected.endsAt.toISOString(),
          entries,
          me: place >= 0 ? { position: place + 1, xp: ranked[place]!.score } : null,
          participating,
        };
      };
      return db.transaction(read, { isolationLevel: 'repeatable read', accessMode: 'read only' });
    },
  };
}

export type Ranking = ReturnType<typeof createRanking>;
