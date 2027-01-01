// PostgreSQL com DATABASE_URL; senão PGlite, em pasta (desenvolvimento) ou em memória (testes).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle as nodeDrizzle } from 'drizzle-orm/node-postgres';
import { migrate as nodeMigrate } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as liteDrizzle } from 'drizzle-orm/pglite';
import { migrate as liteMigrate } from 'drizzle-orm/pglite/migrator';
import pg from 'pg';
import {
  accountConsents,
  badges,
  claimedVisits,
  closedWeeks,
  dailyLessons,
  deletedUsers,
  deviceDays,
  devices,
  errorReports,
  events,
  knownDevices,
  lessonVersions,
  placementAttempts,
  postReports,
  posts,
  profiles,
  rateLimits,
  reviewCards,
  sessions,
  studyProfiles,
  users,
  verificationCodes,
  weeklyGoals,
} from './schema.ts';

const migrationsFolder = join(import.meta.dirname, '../../drizzle');
const tables = {
  users,
  deleted_users: deletedUsers,
  sessions,
  verification_codes: verificationCodes,
  known_devices: knownDevices,
  rate_limits: rateLimits,
  events,
  review_cards: reviewCards,
  study_profiles: studyProfiles,
  weekly_goals: weeklyGoals,
  lesson_versions: lessonVersions,
  placement_attempts: placementAttempts,
  devices,
  device_days: deviceDays,
  daily_lessons: dailyLessons,
  claimed_visits: claimedVisits,
  profiles,
  posts,
  post_reports: postReports,
  error_reports: errorReports,
  badges,
  closed_weeks: closedWeeks,
  account_consents: accountConsents,
};

export type Orm = PgDatabase<PgQueryResultHKT>;

export interface Database {
  orm: Orm;
  /** `folder` só muda nos testes de migração. */
  migrate(folder?: string): Promise<void>;
  /** Falha se o banco não responde ou se as migrações não foram aplicadas. */
  ping(): Promise<void>;
  close(): Promise<void>;
  /** Só para testes. */
  clear(): Promise<void>;
  clearRateLimits(): Promise<void>;
  dump(): Promise<Record<string, Record<string, unknown>[]>>;
}

function wrap(
  orm: Orm,
  migrate: (folder?: string) => Promise<void>,
  end: () => Promise<void>,
): Database {
  let closed: Promise<void> | undefined;
  return {
    orm,
    migrate,
    async ping() {
      await orm.select().from(users).limit(0);
    },
    close: () => (closed ??= end()),
    async clear() {
      // As versões de lição vêm do catálogo, não de pessoas: ficam.
      await orm.execute(
        sql`truncate users, sessions, verification_codes, known_devices, rate_limits, events,
          review_cards, study_profiles, weekly_goals, placement_attempts, devices, device_days,
          daily_lessons, claimed_visits, profiles, posts, help_marks, post_reports, error_reports, badges,
          closed_weeks, account_consents, deleted_users`,
      );
    },
    async clearRateLimits() {
      await orm.delete(rateLimits);
    },
    async dump() {
      const result: Record<string, Record<string, unknown>[]> = {};
      for (const [name, table] of Object.entries(tables)) {
        const rows = await orm.execute(sql`select * from ${table}`);
        result[name] = (rows as unknown as { rows: Record<string, unknown>[] }).rows;
      }
      return result;
    },
  };
}

export async function openDatabase(
  options: { databaseUrl?: string | undefined; dataDir?: string } = {},
): Promise<Database> {
  if (options.databaseUrl) {
    const pool = new pg.Pool({
      connectionString: options.databaseUrl,
      connectionTimeoutMillis: 5000,
    });
    // Sem isto, uma conexão ociosa que cai derruba o processo.
    pool.on('error', () => {});
    const orm = nodeDrizzle(pool);
    return wrap(
      orm,
      (folder = migrationsFolder) => nodeMigrate(orm, { migrationsFolder: folder }),
      () => pool.end(),
    );
  }
  if (options.dataDir) mkdirSync(options.dataDir, { recursive: true });
  const client = new PGlite(options.dataDir);
  await client.waitReady;
  const orm = liteDrizzle(client);
  return wrap(
    orm,
    (folder = migrationsFolder) => liteMigrate(orm, { migrationsFolder: folder }),
    () => client.close(),
  );
}
