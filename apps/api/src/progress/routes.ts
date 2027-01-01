// Progresso, revisão, loja e filhote. Tudo exige sessão, e cada pessoa só alcança o que é seu.
import {
  apiRoutes,
  expectedUserHeader,
  syncEnvelopeSchema,
  syncEventSchema,
  visitHeader,
  type SyncEvent,
} from '@fluengo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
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

/** Leituras por pessoa em um minuto. Uma tela pede duas ou três. */
export const readsPerMinute = 120;

/** Em memória, por processo: basta para ninguém ocupar a API sozinho. */
function readLimit(now: () => Date) {
  let minute = 0;
  const counts = new Map<string, number>();
  return (userId: string) => {
    const current = Math.floor(now().getTime() / 60_000);
    if (current !== minute) {
      minute = current;
      counts.clear();
    }
    const count = (counts.get(userId) ?? 0) + 1;
    counts.set(userId, count);
    if (count > readsPerMinute) throw new HttpError('RATE_LIMITED', { retryAfter: 60 });
  };
}

/** Ausente é `undefined`; o que não for um identificador é recusado. */
function parseVisit(header: unknown) {
  if (header === undefined) return undefined;
  const parsed = z.uuid().safeParse(header);
  if (!parsed.success) throw new HttpError('VALIDATION_FAILED', { fields: [visitHeader] });
  return parsed.data.toLowerCase();
}

export function progressRoutes(
  app: FastifyInstance,
  options: {
    config: Config;
    store: Store;
    progress: Progress;
    devices: Devices;
    now: () => Date;
  },
) {
  const { config, store, progress, devices } = options;
  const checkReads = readLimit(options.now);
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
  const reader = async (request: FastifyRequest) => {
    const who = await principal(request);
    if (!who.guest) checkExpectedUser(request, who.id);
    checkReads(who.id);
    return who.id;
  };
  async function writer(request: FastifyRequest) {
    const who = await principal(request);
    if (!who.guest) checkExpectedUser(request, who.id);
    await store.limit('progress', { ip: request.ip }, who.limitKey);
    const header = request.headers[visitHeader];
    const visit = { id: parseVisit(header), guest: who.guest };
    return { ...who, visit };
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
    const { id: userId, visit } = await writer(request);
    const body = parseBody(apiRoutes.answer.request, request.body);
    const { receipt } = await progress.one(userId, visit, { ...body, kind: 'answer' });
    return { eventId: body.eventId, result: receipt.result, xpAwarded: receipt.xpAwarded };
  });

  app.post(apiRoutes.reviewAnswer.path, async (request) => {
    const { id: userId, device, visit } = await writer(request);
    const body = parseBody(apiRoutes.reviewAnswer.request, request.body);
    const { receipt, studied } = await progress.one(userId, visit, { ...body, kind: 'review' });
    await count(request, device, [studied]);
    return { eventId: body.eventId, result: receipt.result, xpAwarded: receipt.xpAwarded };
  });

  const studies = [
    [apiRoutes.completeLesson, 'lessonCompleted'],
    [apiRoutes.completeStory, 'story'],
  ] as const;
  for (const [route, kind] of studies) {
    app.post(route.path, async (request) => {
      const { id: userId, device, visit } = await writer(request);
      const body = parseBody<object>(route.request, request.body);
      const event = { ...body, kind } as SyncEvent;
      const { receipt, studied } = await progress.one(userId, visit, event);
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
        const { id: userId, visit } = await writer(request);
        const body = parseBody<object>(route.request, request.body);
        const event = { ...body, kind } as SyncEvent;
        return (await progress.one(userId, visit, event, responseLocale(reply))).flui;
      },
    });
  }

  app.post(apiRoutes.sync.path, { bodyLimit: syncBodyLimit }, async (request) => {
    const { id: userId, device, visit } = await writer(request);
    const body = parseBody(syncEnvelopeSchema, request.body);
    const parsed = body.events.map((item) => syncEventSchema.safeParse(item).data);
    const results = await progress.batch(userId, visit, parsed, body);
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
    const { id: userId, visit } = await writer(request);
    const { timeZone } = parseBody(apiRoutes.timeZone.request, request.body);
    await progress.setTimeZone(userId, visit, timeZone);
    return reply.code(204).send();
  });

  app.put(apiRoutes.weeklyGoal.path, async (request, reply) => {
    const { id: userId, visit } = await writer(request);
    const { course, days } = parseBody(apiRoutes.weeklyGoal.request, request.body);
    await progress.setWeeklyGoal(userId, visit, course, days);
    return reply.code(204).send();
  });

  app.get('/streak', async (request) => {
    const id = await reader(request);
    const query = z
      .object({ day: z.iso.date(), completed: z.literal('1').optional() })
      .safeParse(request.query);
    if (!query.success) throw new HttpError('VALIDATION_FAILED', { fields: ['day'] });
    return { streak: await progress.streak(id, query.data.day, query.data.completed === '1') };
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
