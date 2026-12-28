import { requestLocale } from '../locale.ts';
import {
  apiRoutes,
  expectedUserHeader,
  deviceHeader,
  verificationCodePolicy,
  type User,
} from '@fluengo/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type { Config } from '../config.ts';
import { HttpError } from '../errors.ts';
import { messagesFor, type Mail } from '../mail.ts';
import type { Placement } from '../placement/store.ts';
import type { Progress } from '../progress/store.ts';
import { deviceSeconds, sessionSeconds, type Requester, type Store } from './store.ts';

export const cookieName = (config: Config) =>
  config.production ? '__Host-fluengo_session' : 'fluengo_session';

export const deviceCookieName = (config: Config) =>
  config.production ? '__Host-fluengo_device' : 'fluengo_device';

export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const fields = [...new Set(result.error.issues.map((i) => i.path.join('.')).filter(Boolean))];
  throw new HttpError('VALIDATION_FAILED', { fields });
}

export const bearerToken = (request: FastifyRequest) =>
  /^Bearer ([\w-]{1,128})$/i.exec(request.headers.authorization ?? '')?.[1];

/** O token vem do cabeçalho Bearer (Android) ou do cookie (web). */
export function sessionToken(request: FastifyRequest, config: Config): string | undefined {
  return bearerToken(request) ?? request.cookies[cookieName(config)];
}

export function checkExpectedUser(request: FastifyRequest, userId: string | undefined) {
  const expected = request.headers[expectedUserHeader];
  if (expected === undefined) {
    if (request.routeOptions.url === apiRoutes.sync.path)
      throw new HttpError('VALIDATION_FAILED', { fields: [expectedUserHeader] });
    return;
  }
  if (!userId && expected !== 'guest') throw new HttpError('UNAUTHENTICATED');
  if (expected !== (userId ?? 'guest')) throw new HttpError('ACCOUNT_CHANGED');
}

export async function authenticate(request: FastifyRequest, config: Config, store: Store) {
  const token = sessionToken(request, config);
  const user = token ? await store.userByToken(token) : undefined;
  if (!token || !user) throw new HttpError('UNAUTHENTICATED');
  return { user, token };
}

export function accountRoutes(
  app: FastifyInstance,
  options: {
    config: Config;
    store: Store;
    progress: Progress;
    placement: Placement;
    sendLater: (mail: Mail) => void;
    now: () => Date;
  },
) {
  const { config, store, progress, placement, sendLater, now } = options;
  const cookie = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
  } as const;
  const normalized = (email: string) => email.toLowerCase();

  function requester(request: FastifyRequest): Requester {
    const sent = request.headers[deviceHeader] ?? request.cookies[deviceCookieName(config)];
    const device = typeof sent === 'string' && /^[\w-]{43}$/.test(sent) ? sent : undefined;
    return { ip: request.ip, device };
  }

  function deliver(
    reply: FastifyReply,
    session: { user: User; token: string; deviceToken: string },
    client: 'web' | 'android',
  ) {
    if (client === 'android') return session;
    reply.setCookie(cookieName(config), session.token, { ...cookie, maxAge: sessionSeconds });
    reply.setCookie(deviceCookieName(config), session.deviceToken, {
      ...cookie,
      maxAge: deviceSeconds,
    });
    return { user: session.user };
  }

  const authenticated = (request: FastifyRequest) => authenticate(request, config, store);

  function signedOut(reply: FastifyReply, { forgetDevice = false } = {}) {
    reply.clearCookie(cookieName(config), cookie);
    // Sair de todos e excluir a conta esquecem também o aparelho.
    if (forgetDevice) reply.clearCookie(deviceCookieName(config), cookie);
    return reply.code(204).send();
  }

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
      await store.limit('code-request', requester(request), email);
      const exists = (await store.findByEmail(email)) !== undefined;
      const usable = purpose === 'registration' ? !exists : exists;
      const { code, requestId } = await store.issueCode(email, purpose, usable);
      // O envio não é esperado: o tempo de resposta não pode depender do e-mail.
      const messages = messagesFor(requestLocale(request));
      if (purpose === 'registration') {
        sendLater(
          exists ? messages.alreadyRegistered(email) : messages.registrationCode(email, code),
        );
      } else if (exists) {
        sendLater(messages.passwordResetCode(email, code));
      }
      reply.code(202);
      return { expiresInSeconds: verificationCodePolicy.ttlSeconds, requestId };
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
      const from = requester(request);
      await store.limit('code-confirm', from, email);
      const session = await store.redeemCode(purpose, { ...body, email }, from.device);
      return deliver(reply, session, body.client);
    });
  }

  app.post(apiRoutes.login.path, async (request, reply) => {
    const body = parseBody(apiRoutes.login.request, request.body);
    const email = normalized(body.email);
    const from = requester(request);
    const reserved = await store.limit('login', from, email);
    return deliver(reply, await store.login(email, body.password, from, reserved), body.client);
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

  app.delete(apiRoutes.logoutAll.path, async (request, reply) => {
    const { user } = await authenticated(request);
    await store.logoutAll(user.id);
    return signedOut(reply, { forgetDevice: true });
  });

  app.put(apiRoutes.changePassword.path, async (request, reply) => {
    const { user, token } = await authenticated(request);
    const body = parseBody(apiRoutes.changePassword.request, request.body);
    await store.limit('password', { ip: request.ip }, user.email);
    await store.changePassword(user, token, body.currentPassword, body.newPassword);
    return reply.code(204).send();
  });

  app.get(apiRoutes.exportAccount.path, async (request) => {
    const { user } = await authenticated(request);
    const { events, ...study } = await progress.export(user.id);
    return {
      exportedAt: now().toISOString(),
      user,
      events: [...events, ...(await placement.export(user.id))],
      ...study,
    };
  });

  app.delete(apiRoutes.deleteAccount.path, async (request, reply) => {
    const { user } = await authenticated(request);
    const body = parseBody(apiRoutes.deleteAccount.request, request.body);
    await store.limit('password', { ip: request.ip }, user.email);
    await store.deleteAccount(user, body.password);
    return signedOut(reply, { forgetDevice: true });
  });
}
