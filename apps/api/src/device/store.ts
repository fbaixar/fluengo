// Aparelhos registrados (ver `docs/dispositivos.md`). Nenhum IP e nada que identifique o hardware.
import { randomUUID } from 'node:crypto';
import type {
  CourseId,
  Device,
  DeviceConsent,
  DeviceConsentRequest,
  DeviceData,
  DeviceRegistrationRequest,
} from '@fluengo/contracts';
import { and, asc, eq, gt, lt, sql } from 'drizzle-orm';
import { deleteDevices } from '../account/store.ts';
import type { Orm } from '../db/client.ts';
import { dailyLessons, deviceDays, devices, sessions, users } from '../db/schema.ts';
import { HttpError } from '../errors.ts';
import { lockPosts } from '../questions/locks.ts';
import { newToken, sha256 } from '../security.ts';
import { serverDay } from './day.ts';

export type DeviceRow = typeof devices.$inferSelect;
export type Studied = { course: CourseId; lesson: boolean } | undefined;

const newInstallationToken = () => `dev_${newToken()}`;

export const publicDevice = (row: DeviceRow): Device => ({
  id: row.id,
  platform: row.platform,
  appVersion: row.appVersion,
  locale: row.locale,
  firstSeenAt: row.createdAt.toISOString(),
  lastSeenAt: row.lastSeenAt.toISOString(),
});

export const consentOf = (row: DeviceRow): DeviceConsent => ({
  statistics: {
    granted: row.statisticsConsent,
    textVersion: row.statisticsVersion,
    decidedAt: row.statisticsAt?.toISOString() ?? null,
  },
  ads: {
    granted: row.adsConsent,
    textVersion: row.adsVersion,
    decidedAt: row.adsAt?.toISOString() ?? null,
  },
});

export function createDevices(db: Orm, now: () => Date) {
  const mark = (tx: Orm, deviceId: string, course: CourseId | '') =>
    tx
      .insert(deviceDays)
      .values({ deviceId, day: serverDay(now()), course })
      .onConflictDoNothing();

  async function byToken(token: string): Promise<DeviceRow | undefined> {
    const [row] = await db
      .select()
      .from(devices)
      .where(eq(devices.tokenHash, sha256(token)));
    return row;
  }

  /** Última atividade, no máximo uma gravação por dia; leva junto versão e idioma, se vierem. */
  async function touch(row: DeviceRow, info?: DeviceRegistrationRequest) {
    const at = now();
    const day = serverDay(at);
    if (row.lastSeenDay >= day) return;
    // Na mesma transação: a linha travada segura uma retirada do consentimento até gravarmos.
    await db.transaction(async (tx) => {
      const changed = await tx
        .update(devices)
        .set({
          lastSeenAt: at,
          lastSeenDay: day,
          ...(info && { appVersion: info.appVersion, locale: info.locale }),
        })
        .where(and(eq(devices.id, row.id), lt(devices.lastSeenDay, day)))
        .returning({ consent: devices.statisticsConsent });
      if (changed[0]?.consent) await mark(tx, row.id, '');
    });
  }

  /** Aparelhos com sessão válida da conta: sair, vencer ou trocar a senha já os tira daqui. */
  const linkedTo = (userId: string) =>
    db
      .selectDistinct({ device: devices })
      .from(devices)
      .innerJoin(sessions, eq(sessions.deviceId, devices.id))
      .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, now())))
      .orderBy(asc(devices.id));

  /** Tudo o que se guarda do aparelho, para exportar. */
  async function dataOf(row: DeviceRow): Promise<DeviceData> {
    const marks = await db
      .select({ day: deviceDays.day, course: deviceDays.course })
      .from(deviceDays)
      .where(eq(deviceDays.deviceId, row.id))
      .orderBy(asc(deviceDays.day), asc(deviceDays.course));
    return {
      ...publicDevice(row),
      consent: consentOf(row),
      activity: marks.map(({ day, course }) => ({ day, ...(course && { course }) })),
    };
  }

  return {
    byToken,

    /** O aparelho do token, se valer, já com a atividade do dia. */
    async seen(token: string | undefined) {
      const row = token ? await byToken(token) : undefined;
      if (!row) return undefined;
      await touch(row);
      return row;
    },

    /** Com um token que ainda vale, é o mesmo aparelho; senão nasce um novo, com seu visitante. */
    async register(
      info: DeviceRegistrationRequest,
      presented: string | undefined,
      limit: () => Promise<void>,
    ) {
      let token = presented;
      let row = token ? await byToken(token) : undefined;
      if (row) await touch(row, info);
      else {
        await limit();
        token = newInstallationToken();
        const at = now();
        const day = serverDay(at);
        const tokenHash = sha256(token);
        row = await db.transaction(async (tx) => {
          const guestId = randomUUID();
          await tx.insert(users).values({ id: guestId });
          const [created] = await tx
            .insert(devices)
            .values({
              id: randomUUID(),
              tokenHash,
              guestId,
              platform: info.client,
              appVersion: info.appVersion,
              locale: info.locale,
              createdAt: at,
              lastSeenAt: at,
              firstDay: day,
              lastSeenDay: day,
            })
            .returning();
          return created!;
        });
      }
      return { deviceId: row.id, token: token! };
    },

    /** O token antigo para de valer na mesma gravação: de dois pedidos juntos, um falha. */
    async rotate(current: string) {
      const token = newInstallationToken();
      const changed = await db
        .update(devices)
        .set({ tokenHash: sha256(token) })
        .where(eq(devices.tokenHash, sha256(current)))
        .returning({ id: devices.id });
      if (changed.length === 0) throw new HttpError('UNAUTHENTICATED');
      return token;
    },

    remove: (deviceId: string) =>
      db.transaction(async (tx) => {
        await lockPosts(tx);
        await deleteDevices(tx, [deviceId]);
      }),

    async setConsent(row: DeviceRow, sent: DeviceConsentRequest) {
      const at = now();
      const { statistics, ads } = sent;
      return db.transaction(async (tx) => {
        const [updated] = await tx
          .update(devices)
          .set({
            ...(statistics && {
              statisticsConsent: statistics.granted,
              statisticsVersion: statistics.textVersion,
              statisticsAt: at,
            }),
            ...(ads && { adsConsent: ads.granted, adsVersion: ads.textVersion, adsAt: at }),
          })
          .where(eq(devices.id, row.id))
          .returning();
        if (!updated) throw new HttpError('UNAUTHENTICATED');
        if (statistics?.granted) await mark(tx, row.id, '');
        if (statistics && !statistics.granted) {
          await tx.delete(deviceDays).where(eq(deviceDays.deviceId, row.id));
        }
        return consentOf(updated);
      });
    },

    /** O que foi estudado agora, para a estatística de quem a aceitou. */
    async count(row: DeviceRow | undefined, studied: readonly Studied[]) {
      if (!row?.statisticsConsent) return;
      const done = studied.filter((item) => item !== undefined);
      if (done.length === 0) return;
      await db.transaction(async (tx) => {
        // Relido com trava: a retirada feita depois do começo do pedido vale.
        const [current] = await tx
          .select({ consent: devices.statisticsConsent })
          .from(devices)
          .where(eq(devices.id, row.id))
          .for('update');
        if (!current?.consent) return;
        await mark(tx, row.id, '');
        const day = serverDay(now());
        // Sempre na mesma ordem: `daily_lessons` é de todos, e ordens opostas travam em cruz.
        for (const course of [...new Set(done.map((item) => item.course))].sort()) {
          await mark(tx, row.id, course);
          const completed = done.filter((item) => item.course === course && item.lesson).length;
          if (completed === 0) continue;
          await tx
            .insert(dailyLessons)
            .values({ day, course, completed })
            .onConflictDoUpdate({
              target: [dailyLessons.day, dailyLessons.course],
              set: { completed: sql`${dailyLessons.completed} + ${completed}` },
            });
        }
      });
    },

    dataOf,

    async listFor(userId: string) {
      return (await linkedTo(userId)).map(({ device }) => device);
    },

    /** Encerra as sessões do aparelho e revoga o token dele. */
    async disconnect(userId: string, deviceId: string) {
      await db.transaction(async (tx) => {
        await lockPosts(tx);
        // O aparelho antes das sessões, como na entrada: sem travar em cruz.
        const [found] = await tx
          .select({ id: devices.id })
          .from(devices)
          .where(eq(devices.id, deviceId))
          .for('update');
        if (!found) throw new HttpError('NOT_FOUND');
        // Depois da trava: a conta pode ter trocado entre a leitura e o pedido.
        const linked = await tx
          .select({ tokenHash: sessions.tokenHash })
          .from(sessions)
          .where(
            and(
              eq(sessions.userId, userId),
              eq(sessions.deviceId, deviceId),
              gt(sessions.expiresAt, now()),
            ),
          )
          .limit(1);
        if (linked.length === 0) throw new HttpError('NOT_FOUND');
        await tx.delete(sessions).where(eq(sessions.deviceId, deviceId));
        await deleteDevices(tx, [deviceId]);
      });
    },
  };
}

export type Devices = ReturnType<typeof createDevices>;
