// Operações de conta no banco. O que precisa ser atômico é atômico aqui.
import { randomUUID } from 'node:crypto';
import {
  verificationCodePolicy,
  type Acceptance,
  type MarketingChoice,
  type MarketingRequest,
  type User,
} from '@fluengo/contracts';
import { and, eq, gt, inArray, isNotNull, like, lt, lte, ne, notExists, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import {
  accountConsents,
  claimedVisits,
  deletedUsers,
  devices,
  errorReports,
  knownDevices,
  placementAttempts,
  rateLimits,
  sessions,
  users,
  verificationCodes,
} from '../db/schema.ts';
import { HttpError } from '../errors.ts';
import { serverDay } from '../device/day.ts';
import { lockPosts } from '../questions/locks.ts';
import { errorReportRetentionDays } from '../reports/store.ts';
import { hashSecret, ipKey, newCode, newToken, sha256, verifySecret } from '../security.ts';

export const sessionSeconds = 30 * 24 * 60 * 60;
export const deviceSeconds = 180 * 24 * 60 * 60;

type Purpose = 'registration' | 'password-reset';
/**
 * Tentativas por janela: `ip` (todas as contas), `pair` (conta + IP, ou conta + aparelho
 * conhecido) e `total` (a conta, somando os IPs; não vale para aparelho conhecido).
 * O total de confirmações limita a adivinhação de códigos: no máximo 25 janelas tocam um
 * dia; com o teto de `dailyLimits`, são 200 palpites em 10^6 por conta por janela, somando
 * cadastro e recuperação.
 * Na entrada, a senha certa devolve a vaga do IP e a do total (veja `release`): os dois
 * tetos contam erros, com folga para uma turma que entra ao mesmo tempo.
 */
const limits = {
  'code-request': { seconds: 3600, ip: 100, pair: 5, total: 20 },
  'code-confirm': { seconds: 3600, ip: 150, pair: 10, total: 30 },
  login: { seconds: 900, ip: 100, pair: 10, total: 40 },
  // Exige sessão: um terceiro não chega aqui, então não há contador por IP e conta.
  password: { seconds: 900, ip: 30, pair: undefined, total: 10 },
  // Pedidos que gravam progresso (um lote conta como um): só impede encher o banco.
  progress: { seconds: 3600, ip: 3000, pair: undefined, total: 1200 },
  // Perguntar, responder, marcar e denunciar: folga para conversar, não para inundar.
  community: { seconds: 3600, ip: 600, pair: undefined, total: 60 },
} as const;
export type LimitScope = keyof typeof limits;
const daySeconds = 24 * 60 * 60;
/**
 * Tetos de 24 h, além dos de cima. A janela começa no primeiro pedido e não desliza: 24 h que
 * peguem a virada podem ter até o dobro. `pair` fica bem abaixo de `total`: um só IP não pode gastar o
 * dia da conta de outra pessoa. `everyone` soma todas as contas e protege o envio de e-mail; `ip`
 * é um décimo dele, para uma só rede não parar o cadastro de todos.
 */
const dailyLimits: Partial<
  Record<LimitScope, { ip: number; pair: number; total: number; everyone?: number }>
> = {
  'code-request': { ip: 300, pair: 15, total: 50, everyone: 3000 },
  'code-confirm': { ip: 600, pair: 40, total: 200 },
};
/**
 * Rotas sem conta: só há o IP. Folga para várias turmas de 40 na mesma rede, cada pessoa com um
 * começo e até 12 respostas, repetindo o teste.
 */
const anonymousLimits = {
  'placement-start': { seconds: 3600, ip: 400 },
  'placement-answer': { seconds: 3600, ip: 6000 },
  // Registro de aparelho: cabe uma escola abrindo o app junto, não um robô.
  'device-register': { seconds: 3600, ip: 200 },
  // Aviso de erro: vale sem conta, e uma turma pode avisar junto.
  'error-report': { seconds: 3600, ip: 60 },
} as const;
/** Cada aviso pode virar uma linha guardada por 180 dias: há teto de 24 h por rede e no total. */
const dailyAnonymousLimits: Partial<
  Record<keyof typeof anonymousLimits, { ip: number; everyone: number }>
> = {
  'error-report': { ip: 200, everyone: 2000 },
};

export const deviceIdleDays = 180;
export interface Requester {
  ip: string;
  /** Identificador de aparelho apresentado, conhecido ou não. */
  device?: string | undefined;
  /** Token do aparelho registrado: a entrada passa o progresso do visitante para a conta. */
  installation?: string | undefined;
}

/** Vaga reservada em um contador, para devolver só ela e só na mesma janela. */
export interface Slot {
  key: string;
  resetAt: Date;
}

const accountKey = (scope: LimitScope, email: string) => `${scope}:account:${sha256(email)}`;

const publicUser = { id: users.id, email: users.email, role: users.role };
const codeFilter = (email: string, purpose: Purpose) =>
  and(eq(verificationCodes.emailHash, sha256(email)), eq(verificationCodes.purpose, purpose));

/** E-mail nulo é visitante, que não tem sessão, senha nem código: aqui só chegam contas. */
const asUser = (row: { id: string; email: string | null; role: User['role'] }): User => ({
  id: row.id,
  email: row.email!,
  role: row.role,
});

const marketingOf = (row: typeof accountConsents.$inferSelect | undefined): MarketingChoice => ({
  granted: row?.marketing ?? false,
  textVersion: row?.marketingVersion ?? null,
  decidedAt: row?.marketingAt?.toISOString() ?? null,
});

/** Passa o progresso do visitante para a conta, dentro da transação da entrada. */
export type Adopt = (tx: Orm, guestId: string, userId: string) => Promise<void>;

/**
 * Apaga aparelhos e os visitantes deles. Quem chama pega `lockPosts` antes de tudo: apagar pessoa
 * mexe em `posts` pela cascata, mesmo sem mensagem.
 */
export async function deleteDevices(tx: Orm, ids: string[]) {
  if (ids.length === 0) return;
  const gone = await tx
    .delete(devices)
    .where(inArray(devices.id, ids))
    .returning({ guestId: devices.guestId });
  if (gone.length === 0) return;
  const guestIds = gone.map((row) => row.guestId);
  await tx
    .insert(deletedUsers)
    .values(guestIds.map((userId) => ({ userId })))
    .onConflictDoNothing();
  await tx.delete(users).where(inArray(users.id, guestIds));
}

export function createStore(db: Orm, now: () => Date, adopt?: Adopt) {
  const later = (seconds: number) => new Date(now().getTime() + seconds * 1000);

  async function hit(key: string, max: number, seconds: number): Promise<Slot> {
    const current = now().toISOString();
    const reset = later(seconds);
    const expired = sql`${rateLimits.resetAt} <= ${current}::timestamptz`;
    const [row] = await db
      .insert(rateLimits)
      .values({ key, count: 1, resetAt: reset })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
          resetAt: sql`case when ${expired} then ${reset.toISOString()}::timestamptz else ${rateLimits.resetAt} end`,
        },
      })
      .returning();
    if (row!.count > max) {
      const retryAfter = Math.ceil((row!.resetAt.getTime() - now().getTime()) / 1000);
      throw new HttpError('RATE_LIMITED', { retryAfter });
    }
    return { key, resetAt: row!.resetAt };
  }

  /**
   * Devolve uma vaga de cada contador, sem zerar: as falhas de outros continuam contadas. Uma
   * janela que já virou não é descontada, e nenhum contador fica negativo.
   */
  async function release(slots: Slot[]) {
    for (const { key, resetAt } of slots) {
      await db
        .update(rateLimits)
        .set({ count: sql`${rateLimits.count} - 1` })
        .where(
          and(eq(rateLimits.key, key), eq(rateLimits.resetAt, resetAt), gt(rateLimits.count, 0)),
        );
    }
  }

  /** Renova o aparelho apresentado, ou cria um. Nunca adota um valor inventado pelo cliente. */
  async function rememberDevice(tx: Orm, userId: string, presented: string | undefined) {
    const expiresAt = later(deviceSeconds);
    if (presented) {
      const renewed = await tx
        .update(knownDevices)
        .set({ expiresAt })
        .where(
          and(
            eq(knownDevices.tokenHash, sha256(presented)),
            eq(knownDevices.userId, userId),
            gt(knownDevices.expiresAt, now()),
          ),
        )
        .returning({ userId: knownDevices.userId });
      if (renewed.length > 0) return presented;
    }
    const token = newToken();
    await tx.insert(knownDevices).values({ tokenHash: sha256(token), userId, expiresAt });
    return token;
  }

  /** O aparelho registrado que apresentou o token passa a ser o desta conta, e só dela. */
  async function claimDevice(tx: Orm, userId: string, installation: string | undefined) {
    if (!installation) return null;
    const [found] = await tx
      .select({ id: devices.id, guestId: devices.guestId, visitId: devices.visitId })
      .from(devices)
      .where(eq(devices.tokenHash, sha256(installation)))
      .for('update');
    if (!found) return null;
    await tx.update(sessions).set({ deviceId: null }).where(eq(sessions.deviceId, found.id));
    await adopt?.(tx, found.guestId, userId);
    // A visita que acaba fica sendo desta conta; o próximo visitante começa outra.
    await tx.insert(claimedVisits).values({ visitId: found.visitId, userId, claimedAt: now() });
    await tx.update(devices).set({ visitId: randomUUID() }).where(eq(devices.id, found.id));
    return found.id;
  }

  async function startSession(
    tx: Orm,
    userId: string,
    device: string | undefined,
    installation: string | undefined,
  ) {
    const token = newToken();
    const deviceId = await claimDevice(tx, userId, installation);
    await tx
      .insert(sessions)
      .values({ tokenHash: sha256(token), userId, expiresAt: later(sessionSeconds), deviceId });
    return { token, deviceToken: await rememberDevice(tx, userId, device) };
  }

  async function isKnownDevice(email: string, token: string) {
    const rows = await db
      .select({ userId: users.id })
      .from(knownDevices)
      .innerJoin(users, eq(users.id, knownDevices.userId))
      .where(
        and(
          eq(knownDevices.tokenHash, sha256(token)),
          eq(users.email, email),
          gt(knownDevices.expiresAt, now()),
        ),
      );
    return rows.length > 0;
  }

  async function findByEmail(email: string) {
    const [row] = await db.select().from(users).where(eq(users.email, email));
    return row;
  }

  return {
    findByEmail,

    async limitIp(scope: keyof typeof anonymousLimits, ip: string) {
      const { seconds, ip: max } = anonymousLimits[scope];
      const daily = dailyAnonymousLimits[scope];
      const key = `${scope}:ip:${sha256(ipKey(ip))}`;
      await hit(key, max, seconds);
      if (!daily) return;
      await hit(`${key}:day`, daily.ip, daySeconds);
      await hit(`${scope}:everyone:day`, daily.everyone, daySeconds);
    },

    /**
     * A ordem importa: quem já estourou o próprio limite não gasta o total da conta, senão um
     * só IP trancaria a conta de outra pessoa. Devolve as vagas reservadas no IP e no total.
     */
    async limit(scope: LimitScope, { ip, device }: Requester, email: string) {
      const { seconds, pair, total, ip: perIp } = limits[scope];
      const daily = dailyLimits[scope];
      const spend = async (key: string, max: number, perDay: number | undefined) => {
        const slot = await hit(key, max, seconds);
        if (perDay !== undefined) await hit(`${key}:day`, perDay, daySeconds);
        return slot;
      };
      const network = sha256(ipKey(ip));
      const slots = [await spend(`${scope}:ip:${network}`, perIp, daily?.ip)];
      const account = accountKey(scope, email);
      const known =
        pair !== undefined && device !== undefined && (await isKnownDevice(email, device));
      if (pair !== undefined) {
        const own = known ? `device:${sha256(device)}` : `ip:${network}`;
        await spend(`${account}:${own}`, pair, daily?.pair);
      }
      if (!known) slots.push(await spend(account, total, daily?.total));
      if (daily?.everyone !== undefined)
        await hit(`${scope}:everyone:day`, daily.everyone, daySeconds);
      return slots;
    },

    /**
     * Grava um código preso a um pedido novo, sem tocar nos outros. Com `usable: false` faz o
     * mesmo trabalho, mas o código gravado não é enviado a ninguém.
     */
    async issueCode(email: string, purpose: Purpose, usable: boolean) {
      const code = newCode();
      const requestId = newToken();
      await db.insert(verificationCodes).values({
        requestHash: sha256(requestId),
        emailHash: sha256(email),
        purpose,
        codeHash: await hashSecret(usable ? code : newToken()),
        expiresAt: later(verificationCodePolicy.ttlSeconds),
      });
      return { code, requestId };
    },

    /**
     * Confere o código, gasta-o e cria a conta ou troca a senha, tudo ou nada.
     * A tentativa é contada antes da comparação; o uso único é o DELETE na transação.
     */
    async redeemCode(
      purpose: Purpose,
      sent: {
        requestId: string;
        email: string;
        code: string;
        password: string;
        acceptance?: Acceptance | undefined;
      },
      { device, installation }: Requester,
    ) {
      const { email, code, password } = sent;
      const thisRequest = and(
        eq(verificationCodes.requestHash, sha256(sent.requestId)),
        codeFilter(email, purpose),
      );
      const [row] = await db
        .update(verificationCodes)
        .set({ attempts: sql`${verificationCodes.attempts} + 1` })
        .where(
          and(
            thisRequest,
            lt(verificationCodes.attempts, verificationCodePolicy.maxAttempts),
            gt(verificationCodes.expiresAt, now()),
          ),
        )
        .returning({ codeHash: verificationCodes.codeHash });
      if (!(await verifySecret(code, row?.codeHash))) throw new HttpError('INVALID_CODE');
      const passwordHash = await hashSecret(password);

      return db.transaction(async (tx) => {
        // Primeiro o usuário, depois os códigos: a mesma ordem da troca de senha e da
        // exclusão, para o PostgreSQL não travar em cruz. Se o código já foi gasto, desfaz.
        const [user] =
          purpose === 'registration'
            ? await tx
                .insert(users)
                .values({ id: randomUUID(), email, passwordHash })
                .onConflictDoNothing()
                .returning(publicUser)
            : await tx
                .update(users)
                .set({ passwordHash })
                .where(eq(users.email, email))
                .returning(publicUser);
        if (!user) throw new HttpError('INVALID_CODE');
        const spent = await tx
          .delete(verificationCodes)
          .where(thisRequest)
          .returning({ purpose: verificationCodes.purpose });
        if (spent.length === 0) throw new HttpError('INVALID_CODE');
        await tx.delete(verificationCodes).where(codeFilter(email, purpose));
        if (purpose === 'registration' && sent.acceptance) {
          const { terms, marketing } = sent.acceptance;
          const at = now();
          await tx.insert(accountConsents).values({
            userId: user.id,
            adultAt: at,
            ...(terms && { termsVersion: terms, termsAt: at }),
            marketing: marketing.granted,
            marketingVersion: marketing.textVersion,
            marketingAt: at,
          });
        }
        await tx.delete(sessions).where(eq(sessions.userId, user.id));
        await tx.delete(knownDevices).where(eq(knownDevices.userId, user.id));
        const account = asUser(user);
        return { user: account, ...(await startSession(tx, user.id, device, installation)) };
      });
    },

    /** `reserved` são as vagas que `limit` tomou para esta tentativa. */
    async login(email: string, password: string, from: Requester, reserved: Slot[]) {
      const { ip, device, installation } = from;
      const found = await findByEmail(email);
      if (!(await verifySecret(password, found?.passwordHash ?? undefined))) {
        throw new HttpError('INVALID_CREDENTIALS');
      }
      const session = await db.transaction(async (tx) => {
        // Se a senha mudou enquanto conferíamos, a sessão antiga não pode nascer.
        const [current] = await tx
          .select({ ...publicUser, passwordHash: users.passwordHash })
          .from(users)
          .where(eq(users.id, found!.id))
          .for('update');
        if (current?.passwordHash !== found!.passwordHash) {
          throw new HttpError('INVALID_CREDENTIALS');
        }
        // Zera só o contador desta conta neste IP ou aparelho.
        const account = accountKey('login', email);
        const own = [`${account}:ip:${sha256(ipKey(ip))}`];
        if (device) own.push(`${account}:device:${sha256(device)}`);
        await tx.delete(rateLimits).where(inArray(rateLimits.key, own));
        const user = asUser(current);
        return { user, ...(await startSession(tx, user.id, device, installation)) };
      });
      // Fora da transação: entradas do mesmo IP não precisam esperar umas pelas outras.
      await release(reserved);
      return session;
    },

    async userByToken(token: string): Promise<User | undefined> {
      const [user] = await db
        .select(publicUser)
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, now())));
      return user && asUser(user);
    },

    /**
     * Sessão apresentada junto com o aparelho fora de uma entrada: vale como entrada, e o progresso
     * de visitante passa para a conta, para não sobrar para a próxima que usar o aparelho.
     */
    async linkDevice(userId: string, token: string, installation: string | undefined) {
      if (!installation) return;
      const session = eq(sessions.tokenHash, sha256(token));
      // Já ligado, o caso de quase todo pedido: nada a travar.
      const linked = await db
        .select({ id: devices.id })
        .from(sessions)
        .innerJoin(devices, eq(devices.id, sessions.deviceId))
        .where(and(session, eq(devices.tokenHash, sha256(installation))));
      if (linked.length > 0) return;
      await db.transaction(async (tx) => {
        const [user] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, userId))
          .for('update');
        if (!user) throw new HttpError('UNAUTHENTICATED');
        const deviceId = await claimDevice(tx, userId, installation);
        if (deviceId) await tx.update(sessions).set({ deviceId }).where(session);
      });
    },

    async marketing(userId: string) {
      const [row] = await db
        .select()
        .from(accountConsents)
        .where(eq(accountConsents.userId, userId));
      return marketingOf(row);
    },

    async setMarketing(userId: string, { granted, textVersion }: MarketingRequest) {
      const choice = { marketing: granted, marketingVersion: textVersion, marketingAt: now() };
      const [row] = await db
        .insert(accountConsents)
        .values({ userId, ...choice })
        .onConflictDoUpdate({ target: accountConsents.userId, set: choice })
        .returning();
      return marketingOf(row);
    },

    /** Para a exportação da conta; vazio se nada foi registrado. */
    async acceptance(userId: string) {
      const [row] = await db
        .select()
        .from(accountConsents)
        .where(eq(accountConsents.userId, userId));
      if (!row) return undefined;
      return {
        adultAt: row.adultAt?.toISOString() ?? null,
        terms:
          row.termsVersion && row.termsAt
            ? { version: row.termsVersion, acceptedAt: row.termsAt.toISOString() }
            : null,
        marketing: marketingOf(row),
      };
    },

    async logout(token: string) {
      await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
    },

    async logoutAll(userId: string) {
      await db.transaction(async (tx) => {
        await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
        await tx.delete(sessions).where(eq(sessions.userId, userId));
        await tx.delete(knownDevices).where(eq(knownDevices.userId, userId));
      });
    },

    /** Mantém a sessão atual e derruba as outras. */
    async changePassword(user: User, token: string, current: string, next: string) {
      const found = await findByEmail(user.email);
      if (!(await verifySecret(current, found?.passwordHash ?? undefined))) {
        throw new HttpError('INVALID_CREDENTIALS');
      }
      const passwordHash = await hashSecret(next);
      await db.transaction(async (tx) => {
        const changed = await tx
          .update(users)
          .set({ passwordHash })
          .where(and(eq(users.id, user.id), eq(users.passwordHash, found!.passwordHash!)))
          .returning({ id: users.id });
        if (changed.length === 0) throw new HttpError('INVALID_CREDENTIALS');
        await tx
          .delete(sessions)
          .where(and(eq(sessions.userId, user.id), ne(sessions.tokenHash, sha256(token))));
        await tx.delete(knownDevices).where(eq(knownDevices.userId, user.id));
        await tx.delete(verificationCodes).where(codeFilter(user.email, 'password-reset'));
      });
    },

    async deleteAccount(user: User, password: string) {
      const found = await findByEmail(user.email);
      if (!(await verifySecret(password, found?.passwordHash ?? undefined))) {
        throw new HttpError('INVALID_CREDENTIALS');
      }
      const emailHash = sha256(user.email);
      await db.transaction(async (tx) => {
        // As mensagens e as respostas a elas saem em cascata.
        await lockPosts(tx);
        await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update');
        const linked = await tx
          .select({ id: sessions.deviceId })
          .from(sessions)
          .where(and(eq(sessions.userId, user.id), isNotNull(sessions.deviceId)));
        await deleteDevices(
          tx,
          linked.map((row) => row.id!),
        );
        await tx.insert(deletedUsers).values({ userId: user.id }).onConflictDoNothing();
        await tx.delete(users).where(eq(users.id, user.id));
        await tx.delete(verificationCodes).where(eq(verificationCodes.emailHash, emailHash));
        await tx.delete(rateLimits).where(like(rateLimits.key, `%:account:${emailHash}%`));
      });
    },

    /** Apaga o que venceu, para não guardar dados além do necessário. */
    async purgeExpired(idleDays = deviceIdleDays) {
      await db.delete(sessions).where(lte(sessions.expiresAt, now()));
      await db.delete(verificationCodes).where(lte(verificationCodes.expiresAt, now()));
      await db.delete(knownDevices).where(lte(knownDevices.expiresAt, now()));
      await db.delete(rateLimits).where(lte(rateLimits.resetAt, now()));
      await db.delete(placementAttempts).where(lte(placementAttempts.expiresAt, now()));
      const reportsCutoff = new Date(
        now().getTime() - errorReportRetentionDays * 24 * 60 * 60 * 1000,
      );
      await db.delete(errorReports).where(lt(errorReports.createdAt, reportsCutoff));
      const forgotten = new Date(now().getTime() - idleDays * 24 * 60 * 60 * 1000);
      await db.delete(claimedVisits).where(lte(claimedVisits.claimedAt, forgotten));
      // Visitante parado: sem atividade no prazo e sem conta ligada (sessões vencidas já saíram).
      const cutoff = serverDay(forgotten);
      await db.transaction(async (tx) => {
        await lockPosts(tx);
        const idle = await tx
          .select({ id: devices.id })
          .from(devices)
          .where(
            and(
              lt(devices.lastSeenDay, cutoff),
              notExists(
                tx
                  .select({ one: sql`1` })
                  .from(sessions)
                  .where(eq(sessions.deviceId, devices.id)),
              ),
            ),
          );
        await deleteDevices(
          tx,
          idle.map((row) => row.id),
        );
      });
    },
  };
}

export type Store = ReturnType<typeof createStore>;
