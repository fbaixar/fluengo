// Perfil público: ID sorteado, país, nome do Flui e selos. Nunca guarda e-mail nem id interno.
import { randomInt } from 'node:crypto';
import type {
  Badge,
  LearnerLocale,
  Person,
  ProfileRequest,
  ProfileResponse,
} from '@fluengo/contracts';
import { fluiDisplayName, helpXp, weekNumber } from '@fluengo/learning';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import { badges, events, postReports, posts, profiles, users } from '../db/schema.ts';
import { HttpError } from '../errors.ts';

const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newPublicId = () =>
  `FL-${Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')}`;

/** Códigos ISO 3166-1 alfa-2 atribuídos oficialmente (249). */
const countries = new Set(
  `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ
   BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
   CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ
   DE DJ DK DM DO DZ EC EE EG EH ER ES ET
   FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
   HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT
   JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ
   LA LB LC LI LK LR LS LT LU LV LY
   MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
   NA NC NE NF NG NI NL NO NP NR NU NZ OM
   PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA
   RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
   TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
   UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(/\s+/),
);

const kindOrder = ['gold', 'silver', 'bronze', 'teacher', 'helper', 'full-week'] as const;
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const badgeOrder = (a: Badge, b: Badge) =>
  byText(b.week, a.week) ||
  kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind) ||
  byText(a.language ?? '', b.language ?? '');

type ProfileRow = typeof profiles.$inferSelect;
type BadgeRow = typeof badges.$inferSelect;

function toBadge(row: BadgeRow): Badge | undefined {
  const language = row.language === '' ? null : row.language;
  if (language === 'it' && process.env.FLUENGO_ITALIAN !== '1') return undefined;
  return {
    kind: row.kind,
    language,
    week: row.week,
    weekNumber: weekNumber(row.week),
  };
}

async function badgesOf(tx: Orm, userIds: string[]) {
  const map = new Map<string, Badge[]>();
  if (userIds.length === 0) return map;
  const rows = await tx.select().from(badges).where(inArray(badges.userId, userIds));
  for (const row of rows) {
    const badge = toBadge(row);
    if (!badge) continue;
    const list = map.get(row.userId) ?? [];
    list.push(badge);
    map.set(row.userId, list);
  }
  for (const list of map.values()) list.sort(badgeOrder);
  return map;
}

/** O último nome pelo horário do pedido, como em `fluiState`. */
async function namesOf(tx: Orm, userIds: string[]) {
  const latest = new Map<string, { name: string; at: number; eventId: string }>();
  if (userIds.length === 0) return new Map<string, string>();
  const rows = await tx
    .select({ userId: events.userId, entry: events.entry })
    .from(events)
    .where(and(inArray(events.userId, userIds), sql`${events.entry}->>'kind' = 'name'`));
  for (const row of rows) {
    const entry = row.entry;
    if (!entry || entry.kind !== 'name') continue;
    const at = Date.parse(entry.occurredAt);
    const current = latest.get(row.userId);
    if (!current || at > current.at || (at === current.at && entry.eventId > current.eventId)) {
      latest.set(row.userId, { name: entry.name, at, eventId: entry.eventId });
    }
  }
  return new Map([...latest].map(([userId, value]) => [userId, value.name]));
}

function initialOf(name: string | null) {
  if (!name) return 'F';
  return ([...name][0] ?? 'F').toLocaleUpperCase('pt-BR');
}

function toPerson(
  profile: Pick<ProfileRow, 'publicId' | 'country'>,
  name: string | null,
  list: readonly Badge[],
  locale: LearnerLocale,
): Person {
  return {
    publicId: profile.publicId,
    fluiName: name ? fluiDisplayName(name, locale) : null,
    initial: initialOf(name),
    country: profile.country,
    badges: list.slice(0, 3),
  };
}

export function createProfiles(db: Orm, now: () => Date) {
  // O perfil ainda não guarda horário; o relógio fica na mesma assinatura dos outros stores.
  void now;

  async function ensure(tx: Orm, userId: string): Promise<ProfileRow> {
    const [existing] = await tx.select().from(profiles).where(eq(profiles.userId, userId));
    if (existing) return existing;
    const [user] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
    if (!user) throw new HttpError('UNAUTHENTICATED');
    const [again] = await tx.select().from(profiles).where(eq(profiles.userId, userId));
    if (again) return again;
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const [created] = await tx
        .insert(profiles)
        .values({ userId, publicId: newPublicId(), country: null, community: false })
        .onConflictDoNothing()
        .returning();
      if (created) return created;
      const [found] = await tx.select().from(profiles).where(eq(profiles.userId, userId));
      if (found) return found;
    }
    throw new HttpError('INTERNAL_ERROR');
  }

  async function details(tx: Orm, profile: ProfileRow, locale: LearnerLocale) {
    const names = await namesOf(tx, [profile.userId]);
    const badgeMap = await badgesOf(tx, [profile.userId]);
    const [helpRow] = await tx
      .select({ helped: sql<number>`count(*)::int` })
      .from(events)
      .where(and(eq(events.userId, profile.userId), sql`${events.entry}->>'kind' = 'help'`));
    const helped = Number(helpRow?.helped ?? 0);
    const list = badgeMap.get(profile.userId) ?? [];
    return {
      ...toPerson(profile, names.get(profile.userId) ?? null, list, locale),
      badges: list,
      community: profile.community,
      helped,
      nextHelpXp: helpXp(helped),
    } satisfies ProfileResponse;
  }

  return {
    ensure,

    /** Só de quem participa; uma consulta por tabela, nunca uma por pessoa. */
    async people(tx: Orm, userIds: readonly string[], locale: LearnerLocale = 'pt-BR') {
      const ids = [...new Set(userIds)];
      const map = new Map<string, Person>();
      if (ids.length === 0) return map;
      const found = await tx
        .select({
          userId: profiles.userId,
          publicId: profiles.publicId,
          country: profiles.country,
        })
        .from(profiles)
        .where(and(inArray(profiles.userId, ids), eq(profiles.community, true)));
      if (found.length === 0) return map;
      const participantIds = found.map((row) => row.userId);
      const names = await namesOf(tx, participantIds);
      const badgeMap = await badgesOf(tx, participantIds);
      for (const row of found) {
        map.set(
          row.userId,
          toPerson(row, names.get(row.userId) ?? null, badgeMap.get(row.userId) ?? [], locale),
        );
      }
      return map;
    },

    of(userId: string, locale: LearnerLocale = 'pt-BR') {
      return db.transaction(async (tx) => {
        const profile = await ensure(tx, userId);
        return details(tx, profile, locale);
      });
    },

    set(userId: string, input: ProfileRequest, locale: LearnerLocale = 'pt-BR') {
      if (input.country !== null && !countries.has(input.country)) {
        throw new HttpError('VALIDATION_FAILED', { fields: ['country'] });
      }
      return db.transaction(async (tx) => {
        await ensure(tx, userId);
        const [updated] = await tx
          .update(profiles)
          .set({ country: input.country, community: input.community })
          .where(eq(profiles.userId, userId))
          .returning();
        if (!updated) throw new HttpError('UNAUTHENTICATED');
        return details(tx, updated, locale);
      });
    },

    /** O que a comunidade guarda da pessoa, para a exportação da conta. */
    export(userId: string) {
      return db.transaction(async (tx) => {
        const profile = await ensure(tx, userId);
        const badgeList = (await badgesOf(tx, [userId])).get(userId) ?? [];
        const mine = await tx
          .select({
            id: posts.id,
            questionId: posts.questionId,
            lessonId: posts.lessonId,
            body: posts.body,
            createdAt: posts.createdAt,
          })
          .from(posts)
          .where(eq(posts.userId, userId))
          .orderBy(asc(posts.createdAt), asc(posts.id));
        const reports = await tx
          .select({
            postId: postReports.postId,
            reason: postReports.reason,
            createdAt: postReports.createdAt,
          })
          .from(postReports)
          .where(eq(postReports.userId, userId))
          .orderBy(asc(postReports.createdAt), asc(postReports.postId));
        return {
          publicId: profile.publicId,
          country: profile.country,
          community: profile.community,
          badges: badgeList,
          posts: mine.map((row) => ({
            id: row.id,
            questionId: row.questionId,
            lessonId: row.lessonId,
            text: row.body,
            createdAt: row.createdAt.toISOString(),
          })),
          reports: reports.map((row) => ({
            postId: row.postId,
            reason: row.reason,
            createdAt: row.createdAt.toISOString(),
          })),
        };
      });
    },
  };
}

export type Profiles = ReturnType<typeof createProfiles>;
