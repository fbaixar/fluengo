import { responseLocale } from './locale.ts';
import cookies from '@fastify/cookie';
import { apiRoutes } from '@fluengo/contracts';
import Fastify, {
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from 'fastify';
import { accountRoutes, cookieName, installationCookieName, parseBody } from './account/routes.ts';
import { createStore } from './account/store.ts';
import type { Catalog, Entry } from './catalog.ts';
import { closeWeeks } from './community/badges.ts';
import { createProfiles } from './community/profile.ts';
import { createRanking } from './community/ranking.ts';
import { communityRoutes } from './community/routes.ts';
import type { Config } from './config.ts';
import { localeForIp } from './geo.ts';
import { fakeProvider } from './conversation/fake.ts';
import { geminiProvider } from './conversation/gemini.ts';
import type { ConversationProvider } from './conversation/provider.ts';
import { conversationRoutes } from './conversation/routes.ts';
import type { Database } from './db/client.ts';
import { deviceRoutes } from './device/routes.ts';
import { createDevices } from './device/store.ts';
import { HttpError } from './errors.ts';
import type { Mail, Mailer } from './mail.ts';
import { speechRoutes } from './speech/routes.ts';
import { placementRoutes } from './placement/routes.ts';
import { createPlacement } from './placement/store.ts';
import { progressRoutes } from './progress/routes.ts';
import { createProgress } from './progress/store.ts';
import { reportRoutes } from './reports/routes.ts';
import { createReports } from './reports/store.ts';
import { questionRoutes } from './questions/routes.ts';
import { createQuestions } from './questions/store.ts';
import { verifySecret } from './security.ts';

declare module 'fastify' {
  interface FastifyInstance {
    /** Resolve quando não há e-mail em envio. */
    mailIdle(): Promise<void>;
  }
}

export interface AppOptions {
  config: Config;
  db: Database;
  mailer: Mailer;
  catalog: Catalog;
  now?: () => Date;
  /** Só os testes trocam; em uso normal sai da configuração. */
  conversation?: ConversationProvider;
  logger?: FastifyServerOptions['logger'];
}

/** Só o que ajuda a investigar: mensagens de erro do banco trazem dados dos parâmetros. */
const describeError = (error: unknown) => {
  const { name, code, cause } = error as {
    name?: string;
    code?: string;
    cause?: { code?: string };
  };
  return { name, code: code ?? cause?.code };
};

export function buildApp(options: AppOptions) {
  const { config, db, mailer, catalog } = options;
  const now = options.now ?? (() => new Date());
  const logger = options.logger ?? false;
  const app = Fastify({
    logger: logger && {
      ...(logger === true ? {} : logger),
      serializers: {
        // Sem query string: ninguém garante o que um cliente põe nela.
        req: (request: { method: string; url: string; ip: string }) => ({
          method: request.method,
          url: request.url.split('?', 1)[0]!,
          remoteAddress: request.ip,
        }),
      },
    },
    trustProxy: config.trustProxy,
    bodyLimit: 32 * 1024,
    forceCloseConnections: true,
    // URL malformada ou parâmetro longo demais param no roteador, antes do setErrorHandler.
    frameworkErrors: (error, _request, raw) => {
      // O tipo genérico daqui não aceita o corpo; a resposta é a mesma de sempre.
      const reply = raw as unknown as FastifyReply;
      const status = error.statusCode ?? 400;
      void sendError(reply, new HttpError('VALIDATION_FAILED', { status }));
    },
  });
  // `Content-Type: application/json` sem corpo é um corpo vazio, não um erro.
  const parseJson = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (request, body, done) => {
    if (body === '') done(null, undefined);
    else void parseJson(request, body as string, done);
  });
  const progress = createProgress(db.orm, catalog, now);
  const store = createStore(db.orm, now, progress.adopt);
  const devices = createDevices(db.orm, now);
  const placement = createPlacement(db.orm, catalog, now);
  const profiles = createProfiles(db.orm, now);
  const ranking = createRanking(db.orm, profiles, now);
  const reports = createReports(db.orm, catalog, now);
  const questions = createQuestions(db.orm, catalog, progress, profiles, now);

  const sending = new Set<Promise<void>>();
  function sendLater(mail: Mail) {
    const task = mailer
      .send(mail)
      .catch((error: unknown) => app.log.error(describeError(error), 'falha ao enviar e-mail'))
      .finally(() => sending.delete(task));
    sending.add(task);
  }
  app.decorate('mailIdle', async () => {
    await Promise.all(sending);
  });

  const purge = setInterval(
    () =>
      void store
        .purgeExpired(config.deviceIdleDays)
        .catch((error: unknown) => app.log.error(describeError(error), 'falha na limpeza')),
    60 * 60 * 1000,
  );
  purge.unref();
  const weeks = setInterval(
    () =>
      void closeWeeks(db.orm, now).catch((error: unknown) =>
        app.log.error(describeError(error), 'falha ao fechar a semana'),
      ),
    60 * 60 * 1000,
  );
  weeks.unref();
  app.addHook('onClose', async () => {
    clearInterval(purge);
    clearInterval(weeks);
    await Promise.all(sending);
  });

  app.register(cookies);
  // Prepara o hash de comparação: a primeira conta inexistente não pode demorar mais.
  app.addHook('onReady', async () => void (await verifySecret('', undefined)));
  // Sem migrações a API sobe assim mesmo, e /ready avisa.
  app.addHook('onReady', () =>
    progress
      .recordVersions()
      .catch((error: unknown) => app.log.warn(describeError(error), 'versões não registradas')),
  );
  app.addHook('onReady', () =>
    closeWeeks(db.orm, now).catch((error: unknown) =>
      app.log.warn(describeError(error), 'semanas não fechadas'),
    ),
  );

  // CSRF: navegador sempre manda Origin ao mudar estado. Sem ele, só passa quem não usa cookie.
  app.addHook('preValidation', async (request) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
    const { origin } = request.headers;
    if (origin !== undefined) {
      if (!config.origins.includes(origin)) throw new HttpError('ORIGIN_NOT_ALLOWED');
      return;
    }
    const wantsCookie = (request.body as { client?: unknown } | undefined)?.client === 'web';
    const usesCookie =
      request.cookies[cookieName(config)] !== undefined ||
      request.cookies[installationCookieName(config)] !== undefined;
    // Quem manda Bearer de conta não depende do cookie. O Bearer de aparelho não é sessão:
    // se houver cookie, o pedido continua sendo de navegador e precisa de Origin.
    const authorization = request.headers.authorization ?? '';
    const deviceBearer = /^Bearer dev_[\w-]{43}$/i.test(authorization);
    const bearer = /^Bearer [\w-]{1,128}$/i.test(authorization) && !deviceBearer;
    if (wantsCookie || (usesCookie && !bearer)) {
      throw new HttpError('ORIGIN_NOT_ALLOWED');
    }
  });

  function sendError(reply: FastifyReply, error: HttpError) {
    if (error.retryAfter) reply.header('retry-after', error.retryAfter);
    return reply.code(error.status).send(error.body(responseLocale(reply)));
  }
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) return sendError(reply, error);
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) {
      return sendError(reply, new HttpError('VALIDATION_FAILED', { status }));
    }
    request.log.error(describeError(error), 'erro inesperado');
    return sendError(reply, new HttpError('INTERNAL_ERROR'));
  });
  app.setNotFoundHandler((_request, reply) => sendError(reply, new HttpError('NOT_FOUND')));

  app.get(apiRoutes.health.path, async () => ({ status: 'ok' }));
  app.get('/locale', async (request, reply) => {
    reply.header('cache-control', 'private, no-store');
    return {
      locale: localeForIp(request.ip),
      italianUiEnabled: process.env.FLUENGO_ITALIAN_UI === '1',
      englishEnabled: process.env.FLUENGO_ENGLISH === '1',
      italianEnabled: process.env.FLUENGO_ITALIAN === '1',
    };
  });
  app.get('/ready', async (request, reply) => {
    try {
      await db.ping();
    } catch (error) {
      request.log.error(describeError(error), 'banco indisponível');
      return sendError(reply, new HttpError('INTERNAL_ERROR', { status: 503 }));
    }
    return { status: 'ok' };
  });

  app.register(async (scope) => {
    accountRoutes(scope, {
      config,
      store,
      progress,
      placement,
      devices,
      profiles,
      sendLater,
      now,
    });
  });
  app.register(async (scope) => {
    placementRoutes(scope, { config, store, placement });
  });
  app.register(async (scope) => {
    speechRoutes(scope, { catalog, now });
  });
  app.register(async (scope) => {
    progressRoutes(scope, { config, store, progress, devices, now });
  });
  app.register(async (scope) => {
    deviceRoutes(scope, { config, store, progress, devices, now });
  });
  app.register(async (scope) => {
    communityRoutes(scope, { config, store, profiles, ranking });
  });
  app.register(async (scope) => {
    reportRoutes(scope, { config, store, reports });
  });
  app.register(async (scope) => {
    questionRoutes(scope, { config, store, questions });
  });

  const { provider, apiKey, model } = config.conversation;
  const ai =
    options.conversation ??
    (provider === 'fake'
      ? fakeProvider()
      : provider === 'gemini'
        ? geminiProvider({ key: apiKey!, model })
        : undefined);
  app.register(async (scope) => {
    conversationRoutes(scope, { config, store, catalog, provider: ai, now });
  });

  function cached<T>(request: FastifyRequest, reply: FastifyReply, found: Entry<T> | undefined) {
    if (!found) throw new HttpError('NOT_FOUND');
    reply.header('etag', found.etag);
    reply.header('cache-control', 'public, max-age=60, must-revalidate');
    const known = request.headers['if-none-match']?.split(',') ?? [];
    if (known.some((tag) => tag.trim().replace(/^W\//, '') === found.etag)) {
      return reply.code(304).send();
    }
    return reply.send(found.body);
  }
  app.get(apiRoutes.courses.path, async (request, reply) => {
    const { from } = parseBody(apiRoutes.courses.request, request.query);
    if (
      (from === 'it-IT' && process.env.FLUENGO_ITALIAN_UI !== '1') ||
      (from === 'en-US' && process.env.FLUENGO_ENGLISH !== '1')
    )
      throw new HttpError('VALIDATION_FAILED', { fields: ['from'] });
    return cached(request, reply, catalog.courses(from));
  });
  app.get<{ Params: { courseId: string } }>(apiRoutes.course.path, async (request, reply) =>
    cached(request, reply, catalog.course(request.params.courseId)),
  );
  app.get<{ Params: { lessonId: string } }>(apiRoutes.lesson.path, async (request, reply) =>
    cached(request, reply, catalog.lesson(request.params.lessonId)),
  );
  app.get<{ Params: { courseId: string } }>(apiRoutes.stories.path, async (request, reply) =>
    cached(request, reply, catalog.stories(request.params.courseId)),
  );
  app.get<{ Params: { storyId: string } }>(apiRoutes.story.path, async (request, reply) =>
    cached(request, reply, catalog.storyDetail(request.params.storyId)),
  );

  return app;
}
