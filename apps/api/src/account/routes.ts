import { apiRoutes, verificationCodePolicy, type User } from '@fluengo/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type { Config } from '../config.ts';
import { HttpError } from '../errors.ts';
import { messages, type Mail } from '../mail.ts';
import { sessionSeconds, type Store } from './store.ts';

/** Ainda não está nos contratos: sair de todos os aparelhos. */
const logoutAllPath = '/sessions';

export const cookieName = (config: Config) =>
  config.production ? '__Host-fluengo_session' : 'fluengo_session';

export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const fields = [...new Set(result.error.issues.map((i) => i.path.join('.')).filter(Boolean))];
  throw new HttpError('VALIDATION_FAILED', { fields });
}

export const bearerToken = (request: FastifyRequest) =>
  /^Bearer ([\w-]{1,128})$/.exec(request.headers.authorization ?? '')?.[1];

/** O token vem do cabeçalho Bearer (Android) ou do cookie (web). */
export function sessionToken(request: FastifyRequest, config: Config): string | undefined {
  return bearerToken(request) ?? request.cookies[cookieName(config)];
}

export function accountRoutes(
  app: FastifyInstance,
  options: { config: Config; store: Store; sendLater: (mail: Mail) => void; now: () => Date },
) {
  const { config, store, sendLater, now } = options;
  const cookie = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
  } as const;
  const normalized = (email: string) => email.toLowerCase();

  function deliver(
    reply: FastifyReply,
    session: { user: User; token: string },
    client: 'web' | 'android',
  ) {
    if (client === 'android') return { user: session.user, token: session.token };
    reply.setCookie(cookieName(config), session.token, { ...cookie, maxAge: sessionSeconds });
    return { user: session.user };
  }

  async function authenticated(request: FastifyRequest) {
    const token = sessionToken(request, config);
    const user = token ? await store.userByToken(token) : undefined;
    if (!token || !user) throw new HttpError('UNAUTHENTICATED');
    return { user, token };
  }

  const signedOut = (reply: FastifyReply) =>
    reply.clearCookie(cookieName(config), cookie).code(204).send();

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  const requests = [
    ['registration', apiRoutes.requestRegistration],
    ['password-reset', apiRoutes.requestPasswordReset],
  ] as const;
  for (const [purpose, route] of requests) {
    app.post(route.path, async (request, reply) => {
      const email = normalized(parseBody(route.request, request.body).email);
      await store.limit('code-request', request.ip, email);
      const exists = (await store.findByEmail(email)) !== undefined;
      const usable = purpose === 'registration' ? !exists : exists;
      const code = await store.issueCode(email, purpose, usable);
      // O envio não é esperado: o tempo de resposta não pode depender do e-mail.
      if (purpose === 'registration') {
        sendLater(
          exists ? messages.alreadyRegistered(email) : messages.registrationCode(email, code),
        );
      } else if (exists) {
        sendLater(messages.passwordResetCode(email, code));
      }
      reply.code(202);
      return { expiresInSeconds: verificationCodePolicy.ttlSeconds };
    });
  }

  const confirmations = [
    ['registration', apiRoutes.confirmRegistration],
    ['password-reset', apiRoutes.confirmPasswordReset],
  ] as const;
  for (const [purpose, route] of confirmations) {
    app.post(route.path, async (request, reply) => {
      const body = parseBody(route.request, request.body);
      const email = normalized(body.email);
      await store.limit('code-confirm', request.ip, email);
      const session = await store.redeemCode(email, purpose, body.code, body.password);
      return deliver(reply, session, body.client);
    });
  }

  app.post(apiRoutes.login.path, async (request, reply) => {
    const body = parseBody(apiRoutes.login.request, request.body);
    const email = normalized(body.email);
    await store.limit('login', request.ip, email);
    return deliver(reply, await store.login(email, body.password), body.client);
  });

  app.get(apiRoutes.currentSession.path, async (request) => {
    const token = sessionToken(request, config);
    return { user: (token ? await store.userByToken(token) : undefined) ?? null };
  });

  app.delete(apiRoutes.logout.path, async (request, reply) => {
    const token = sessionToken(request, config);
    if (token) await store.logout(token);
    return signedOut(reply);
  });

  app.delete(logoutAllPath, async (request, reply) => {
    const { user } = await authenticated(request);
    await store.logoutAll(user.id);
    return signedOut(reply);
  });

  app.put(apiRoutes.changePassword.path, async (request, reply) => {
    const { user, token } = await authenticated(request);
    const body = parseBody(apiRoutes.changePassword.request, request.body);
    await store.limit('password', request.ip, user.email);
    await store.changePassword(user, token, body.currentPassword, body.newPassword);
    return reply.code(204).send();
  });

  app.get(apiRoutes.exportAccount.path, async (request) => {
    const { user } = await authenticated(request);
    // Progresso ainda não existe no banco; as listas saem vazias.
    return {
      exportedAt: now().toISOString(),
      user,
      events: [],
      studyDays: [],
      weeklyGoals: [],
    };
  });

  app.delete(apiRoutes.deleteAccount.path, async (request, reply) => {
    const { user } = await authenticated(request);
    const body = parseBody(apiRoutes.deleteAccount.request, request.body);
    await store.limit('password', request.ip, user.email);
    await store.deleteAccount(user, body.password);
    return signedOut(reply);
  });
}
