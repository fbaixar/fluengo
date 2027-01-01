// Registro e dados do aparelho. O token do aparelho só alcança o próprio aparelho e o visitante
// dele; a lista de aparelhos exige a sessão da conta.
import { apiRoutes } from '@fluengo/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  authenticate,
  checkExpectedUser,
  installationCookieName,
  installationToken,
  parseBody,
  refuseCookiesFromAndroid,
  sessionToken,
} from '../account/routes.ts';
import type { Store } from '../account/store.ts';
import type { Config } from '../config.ts';
import { HttpError } from '../errors.ts';
import type { Progress } from '../progress/store.ts';
import { consentOf, publicDevice, type Devices } from './store.ts';

/** O máximo que os navegadores aceitam. */
const cookieSeconds = 400 * 24 * 60 * 60;

function deviceIdParam(value: unknown) {
  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) throw new HttpError('NOT_FOUND');
  return parsed.data.toLowerCase();
}

export function deviceRoutes(
  app: FastifyInstance,
  options: {
    config: Config;
    store: Store;
    progress: Progress;
    devices: Devices;
    now: () => Date;
  },
) {
  const { config, store, progress, devices, now } = options;
  const cookie = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
  } as const;
  const remember = (reply: FastifyReply, token: string) =>
    reply.setCookie(installationCookieName(config), token, { ...cookie, maxAge: cookieSeconds });

  async function device(request: FastifyRequest) {
    const token = installationToken(request, config);
    const found = await devices.seen(token);
    if (!token || !found) throw new HttpError('UNAUTHENTICATED');
    return { row: found, token };
  }

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.post(apiRoutes.registerDevice.path, async (request, reply) => {
    const body = parseBody(apiRoutes.registerDevice.request, request.body);
    refuseCookiesFromAndroid(request, body.client, config);
    const { deviceId, token } = await devices.register(
      body,
      installationToken(request, config),
      () => store.limitIp('device-register', request.ip),
    );
    const session = sessionToken(request, config);
    const user = session ? await store.userByToken(session) : undefined;
    if (user) await store.linkDevice(user.id, session!, token);
    // Lida depois da ligação: quem abriu já na conta recebe a visita nova.
    const visit = (await devices.byToken(token))?.visitId;
    if (!visit) throw new HttpError('UNAUTHENTICATED');
    if (body.client === 'android') return { deviceId, token, visit };
    remember(reply, token);
    return { deviceId, visit };
  });

  app.post(apiRoutes.rotateDeviceToken.path, async (request, reply) => {
    const { token } = await device(request);
    const fresh = await devices.rotate(token);
    // Quem veio pelo cookie recebe cookie; o resto, o token no corpo.
    if (request.cookies[installationCookieName(config)] !== token) return { token: fresh };
    remember(reply, fresh);
    return {};
  });

  app.delete(apiRoutes.forgetDevice.path, async (request, reply) => {
    const { row } = await device(request);
    await devices.remove(row.id);
    reply.clearCookie(installationCookieName(config), cookie);
    return reply.code(204).send();
  });

  app.get(apiRoutes.exportDevice.path, async (request) => {
    const { row } = await device(request);
    return {
      exportedAt: now().toISOString(),
      device: await devices.dataOf(row),
      ...(await progress.export(row.guestId)),
    };
  });

  app.get(apiRoutes.deviceConsent.path, async (request) => consentOf((await device(request)).row));

  app.put(apiRoutes.setDeviceConsent.path, async (request) => {
    const { row } = await device(request);
    return devices.setConsent(row, parseBody(apiRoutes.setDeviceConsent.request, request.body));
  });

  app.get(apiRoutes.accountDevices.path, async (request) => {
    const { user } = await authenticate(request, config, store);
    checkExpectedUser(request, user.id);
    const current = await devices.seen(installationToken(request, config));
    const list = await devices.listFor(user.id);
    return {
      devices: list.map((row) => ({ ...publicDevice(row), current: row.id === current?.id })),
    };
  });

  app.delete<{ Params: { deviceId: string } }>(
    apiRoutes.disconnectDevice.path,
    async (request, reply) => {
      const { user } = await authenticate(request, config, store);
      checkExpectedUser(request, user.id);
      await devices.disconnect(user.id, deviceIdParam(request.params.deviceId));
      return reply.code(204).send();
    },
  );
}
