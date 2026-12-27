// Operações de conta no banco. O que precisa ser atômico é atômico aqui.
import { randomUUID } from 'node:crypto';
import { verificationCodePolicy, type User } from '@fluengo/contracts';
import { and, eq, gt, like, lt, lte, ne, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import { rateLimits, sessions, users, verificationCodes } from '../db/schema.ts';
import { HttpError } from '../errors.ts';
import { hashSecret, newCode, newToken, sha256, verifySecret } from '../security.ts';

export const sessionSeconds = 30 * 24 * 60 * 60;
const windowSeconds = 15 * 60;

type Purpose = 'registration' | 'password-reset';
/** Tentativas por janela de 15 minutos. */
const limits = {
  'code-request': { ip: 20, account: 5 },
  'code-confirm': { ip: 30, account: 10 },
  login: { ip: 30, account: 10 },
  password: { ip: 30, account: 10 },
} as const;
export type LimitScope = keyof typeof limits;

const publicUser = { id: users.id, email: users.email, role: users.role };
const codeFilter = (email: string, purpose: Purpose) =>
  and(eq(verificationCodes.emailHash, sha256(email)), eq(verificationCodes.purpose, purpose));

export function createStore(db: Orm, now: () => Date) {
  const later = (seconds: number) => new Date(now().getTime() + seconds * 1000);

  async function hit(key: string, max: number) {
    const current = now().toISOString();
    const reset = later(windowSeconds);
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
  }

  async function startSession(tx: Orm, userId: string): Promise<string> {
    const token = newToken();
    await tx
      .insert(sessions)
      .values({ tokenHash: sha256(token), userId, expiresAt: later(sessionSeconds) });
    return token;
  }

  async function findByEmail(email: string) {
    const [row] = await db.select().from(users).where(eq(users.email, email));
    return row;
  }

  return {
    findByEmail,

    async limit(scope: LimitScope, ip: string, email: string) {
      await hit(`${scope}:ip:${sha256(ip)}`, limits[scope].ip);
      await hit(`${scope}:account:${sha256(email)}`, limits[scope].account);
    },

    /**
     * Grava um código novo e invalida o anterior. Com `usable: false` faz o mesmo trabalho,
     * mas o código gravado não é enviado a ninguém.
     */
    async issueCode(email: string, purpose: Purpose, usable: boolean): Promise<string> {
      const code = newCode();
      const codeHash = await hashSecret(usable ? code : newToken());
      const values = { codeHash, attempts: 0, expiresAt: later(verificationCodePolicy.ttlSeconds) };
      await db
        .insert(verificationCodes)
        .values({ emailHash: sha256(email), purpose, ...values })
        .onConflictDoUpdate({
          target: [verificationCodes.emailHash, verificationCodes.purpose],
          set: values,
        });
      return code;
    },

    /**
     * Confere o código, gasta-o e cria a conta ou troca a senha, tudo ou nada.
     * A tentativa é contada antes da comparação; o uso único é o DELETE na transação.
     */
    async redeemCode(email: string, purpose: Purpose, code: string, password: string) {
      const [row] = await db
        .update(verificationCodes)
        .set({ attempts: sql`${verificationCodes.attempts} + 1` })
        .where(
          and(
            codeFilter(email, purpose),
            lt(verificationCodes.attempts, verificationCodePolicy.maxAttempts),
            gt(verificationCodes.expiresAt, now()),
          ),
        )
        .returning({ codeHash: verificationCodes.codeHash });
      if (!(await verifySecret(code, row?.codeHash))) throw new HttpError('INVALID_CODE');
      const passwordHash = await hashSecret(password);

      return db.transaction(async (tx) => {
        const spent = await tx
          .delete(verificationCodes)
          .where(and(codeFilter(email, purpose), eq(verificationCodes.codeHash, row!.codeHash)))
          .returning({ purpose: verificationCodes.purpose });
        if (spent.length === 0) throw new HttpError('INVALID_CODE');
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
        await tx.delete(sessions).where(eq(sessions.userId, user.id));
        return { user, token: await startSession(tx, user.id) };
      });
    },

    async login(email: string, password: string) {
      const found = await findByEmail(email);
      if (!(await verifySecret(password, found?.passwordHash))) {
        throw new HttpError('INVALID_CREDENTIALS');
      }
      return db.transaction(async (tx) => {
        // Se a senha mudou enquanto conferíamos, a sessão antiga não pode nascer.
        const [current] = await tx
          .select({ ...publicUser, passwordHash: users.passwordHash })
          .from(users)
          .where(eq(users.id, found!.id))
          .for('update');
        if (current?.passwordHash !== found!.passwordHash) {
          throw new HttpError('INVALID_CREDENTIALS');
        }
        await tx.delete(rateLimits).where(eq(rateLimits.key, `login:account:${sha256(email)}`));
        const user: User = { id: current.id, email: current.email, role: current.role };
        return { user, token: await startSession(tx, user.id) };
      });
    },

    async userByToken(token: string): Promise<User | undefined> {
      const [user] = await db
        .select(publicUser)
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, now())));
      return user;
    },

    async logout(token: string) {
      await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
    },

    async logoutAll(userId: string) {
      await db.delete(sessions).where(eq(sessions.userId, userId));
    },

    /** Mantém a sessão atual e derruba as outras. */
    async changePassword(user: User, token: string, current: string, next: string) {
      const found = await findByEmail(user.email);
      if (!(await verifySecret(current, found?.passwordHash))) {
        throw new HttpError('INVALID_CREDENTIALS');
      }
      const passwordHash = await hashSecret(next);
      await db.transaction(async (tx) => {
        const changed = await tx
          .update(users)
          .set({ passwordHash })
          .where(and(eq(users.id, user.id), eq(users.passwordHash, found!.passwordHash)))
          .returning({ id: users.id });
        if (changed.length === 0) throw new HttpError('INVALID_CREDENTIALS');
        await tx
          .delete(sessions)
          .where(and(eq(sessions.userId, user.id), ne(sessions.tokenHash, sha256(token))));
        await tx.delete(verificationCodes).where(codeFilter(user.email, 'password-reset'));
      });
    },

    async deleteAccount(user: User, password: string) {
      const found = await findByEmail(user.email);
      if (!(await verifySecret(password, found?.passwordHash))) {
        throw new HttpError('INVALID_CREDENTIALS');
      }
      const emailHash = sha256(user.email);
      await db.transaction(async (tx) => {
        await tx.delete(users).where(eq(users.id, user.id));
        await tx.delete(verificationCodes).where(eq(verificationCodes.emailHash, emailHash));
        await tx.delete(rateLimits).where(like(rateLimits.key, `%:account:${emailHash}`));
      });
    },

    /** Apaga o que venceu, para não guardar dados além do necessário. */
    async purgeExpired() {
      await db.delete(sessions).where(lte(sessions.expiresAt, now()));
      await db.delete(verificationCodes).where(lte(verificationCodes.expiresAt, now()));
      await db.delete(rateLimits).where(lte(rateLimits.resetAt, now()));
    },
  };
}

export type Store = ReturnType<typeof createStore>;
