// Progresso, revisão, loja e filhote. Tudo exige sessão, e cada pessoa só alcança o que é seu.
import {
  apiRoutes,
  expectedUserHeader,
  syncEnvelopeSchema,
  syncEventSchema,
  type SyncEvent,
} from '@fluengo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  authenticate,
  checkExpectedUser,
  installationToken,
  parseBody,
  sessionToken,
} from '../account/routes.ts';
import type { Store } from '../account/store.ts';
import type { Config } from '../config.ts';
import type { Devices } from '../device/store.ts';
import { HttpError } from '../errors.ts';
import { responseLocale } from '../locale.ts';
import { sha256 } from '../security.ts';
import type { Progress } from './store.ts';

/** Um lote cheio, com respostas digitadas, passa do limite padrão das outras rotas. */
const syncBodyLimit = 512 * 1024;

export function progressRoutes(
  app: FastifyInstance,
  options: { config: Config; store: Store; progress: Progress; devices: Devices },
) {
  const { config, store, progress, devices } = options;
  /**
   * A conta da sessão ou, quando o pedido se diz `guest` e traz o token do aparelho, o visitante
   * dele. Sem o `guest` explícito, sessão vencida continua sendo 401.
   */
  async function principal(request: FastifyRequest) {
    const installation = installationToken(request, config);
    const device = await devices.seen(installation);
    if (installation && request.headers[expectedUserHeader] === 'guest') {
      const token = sessionToken(request, config);
      if (token && (await store.userByToken(token))) throw new HttpError('ACCOUNT_CHANGED');
      if (!device) throw new HttpError('UNAUTHENTICATED');
      return { id: device.guestId, limitKey: device.guestId, device, guest: true };
    }
    const { user } = await authenticate(request, config, store);
    return { id: user.id, limitKey: user.email, device, guest: false };
  }
  /** A estatística é opcional: o progresso já foi gravado, e a falha dela não vira erro. */
  const count = (request: FastifyRequest, ...[device, studied]: Parameters<Devices['count']>) =>
    devices.count(device, studied).catch((error: unknown) => {
      request.log.warn({ name: (error as Error).name }, 'estatística não registrada');
    });
  const reader = async (request: FastifyRequest) => (await principal(request)).id;
  async function writer(request: FastifyRequest) {
    const who = await principal(request);
    if (!who.guest) checkExpectedUser(request, who.id);
    await store.limit('progress', { ip: request.ip }, who.limitKey);
    return who;
  }

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  // Mesmo um resumo vazio tem uma representação por idioma. Só valide após autenticar.
  app.addHook('onSend', async (request, reply, payload) => {
    const locale = reply.getHeader('content-language');
    if (
      !['GET', 'HEAD'].includes(request.method) ||
      reply.statusCode !== 200 ||
      typeof locale !== 'string' ||
      typeof payload !== 'string'
    )
      return payload;
    const tag = '"' + sha256(locale + '\n' + payload) + '"';
    reply.header('etag', tag);
    const known = request.headers['if-none-match']?.split(',') ?? [];
    if (known.some((value) => value.trim().replace(/^W\//, '') === tag || value.trim() === '*')) {
      reply.code(304);
      return null;
    }
    return payload;
  });

  app.post(apiRoutes.answer.path, async (request) => {
    const { id: userId } = await writer(request);
    const body = parseBody(apiRoutes.answer.request, request.body);
    const { receipt } = await progress.one(userId, { ...body, kind: 'answer' });
    return { eventId: body.eventId, result: receipt.result, xpAwarded: receipt.xpAwarded };
  });

  app.post(apiRoutes.reviewAnswer.path, async (request) => {
    const { id: userId, device } = await writer(request);
    const body = parseBody(apiRoutes.reviewAnswer.request, request.body);
    const { receipt, studied } = await progress.one(userId, { ...body, kind: 'review' });
    await count(request, device, [studied]);
    return { eventId: body.eventId, result: receipt.result, xpAwarded: receipt.xpAwarded };
  });

  const studies = [
    [apiRoutes.completeLesson, 'lessonCompleted'],
    [apiRoutes.completeStory, 'story'],
  ] as const;
  for (const [route, kind] of studies) {
    app.post(route.path, async (request) => {
      const { id: userId, device } = await writer(request);
      const body = parseBody<object>(route.request, request.body);
      const event = { ...body, kind } as SyncEvent;
      const { receipt, studied } = await progress.one(userId, event);
      await count(request, device, [studied]);
      return { eventId: (body as { eventId: string }).eventId, xpAwarded: receipt.xpAwarded };
    });
  }

  const commands = [
    [apiRoutes.buy, 'buy'],
    [apiRoutes.feed, 'feed'],
    [apiRoutes.wear, 'wear'],
    [apiRoutes.fluiName, 'name'],
  ] as const;
  for (const [route, kind] of commands) {
    app.route({
      method: route.method,
      url: route.path,
      handler: async (request, reply) => {
        const { id: userId } = await writer(request);
        const body = parseBody<object>(route.request, request.body);
        return (await progress.one(userId, { ...body, kind } as SyncEvent, responseLocale(reply)))
          .flui;
      },
    });
  }

  app.post(apiRoutes.sync.path, { bodyLimit: syncBodyLimit }, async (request) => {
    const { id: userId, device } = await writer(request);
    const body = parseBody(syncEnvelopeSchema, request.body);
    const parsed = body.events.map((item) => syncEventSchema.safeParse(item).data);
    const results = await progress.batch(userId, parsed, body);
    await count(
      request,
      device,
      results.map((result) => (result instanceof Error ? undefined : result.studied)),
    );
    return {
      results: results.map((result, index) => {
        const sent = (body.events[index] as { eventId?: unknown } | null)?.eventId;
        const eventId = typeof sent === 'string' ? sent.slice(0, 64) : '';
        return result instanceof Error
          ? { eventId, status: 'rejected', code: result.code }
          : { eventId, status: result.status };
      }),
    };
  });

  app.put(apiRoutes.timeZone.path, async (request, reply) => {
    const { id: userId } = await writer(request);
    const { timeZone } = parseBody(apiRoutes.timeZone.request, request.body);
    await progress.setTimeZone(userId, timeZone);
    return reply.code(204).send();
  });

  app.put(apiRoutes.weeklyGoal.path, async (request, reply) => {
    const { id: userId } = await writer(request);
    const { course, days } = parseBody(apiRoutes.weeklyGoal.request, request.body);
    await progress.setWeeklyGoal(userId, course, days);
    return reply.code(204).send();
  });

  app.get(apiRoutes.progress.path, async (request, reply) => {
    const userId = await reader(request);
    const { course } = parseBody(apiRoutes.progress.request, request.query);
    return progress.course(userId, course, responseLocale(reply));
  });
  app.get(apiRoutes.reviewQueue.path, async (request) => {
    const userId = await reader(request);
    const { course } = parseBody(apiRoutes.reviewQueue.request, request.query);
    return { items: await progress.reviewQueue(userId, course) };
  });
  app.get(apiRoutes.progressSummary.path, async (request, reply) =>
    progress.summary(await reader(request), responseLocale(reply)),
  );
  app.get(apiRoutes.shop.path, async (request, reply) =>
    progress.shop(await reader(request), responseLocale(reply)),
  );
  app.get(apiRoutes.flui.path, async (request, reply) =>
    progress.flui(await reader(request), responseLocale(reply)),
  );
}
