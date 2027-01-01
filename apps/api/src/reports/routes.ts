// Avisos de erro (sem conta) e painel da comunidade (só papel admin).
import { apiRoutes } from '@fluengo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { authenticate, checkExpectedUser, parseBody, sessionToken } from '../account/routes.ts';
import type { Store } from '../account/store.ts';
import type { Config } from '../config.ts';
import { HttpError } from '../errors.ts';
import type { Reports } from './store.ts';

/** Ausente é `undefined`; o que não for um identificador é recusado. */
function parseId(value: unknown, field: string) {
  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) throw new HttpError('VALIDATION_FAILED', { fields: [field] });
  return parsed.data;
}

export function reportRoutes(
  app: FastifyInstance,
  options: { config: Config; store: Store; reports: Reports },
) {
  const { config, store, reports } = options;

  /** O aviso vale sem conta; quando há sessão, ela só confere a conta esperada. */
  async function visitor(request: FastifyRequest) {
    const token = sessionToken(request, config);
    const userId = token ? (await store.userByToken(token))?.id : undefined;
    checkExpectedUser(request, userId);
  }

  async function admin(request: FastifyRequest) {
    const { user } = await authenticate(request, config, store);
    if (user.role !== 'admin') throw new HttpError('FORBIDDEN');
    return user;
  }

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.post(apiRoutes.reportError.path, async (request, reply) => {
    await store.limitIp('error-report', request.ip);
    const body = parseBody(apiRoutes.reportError.request, request.body);
    await visitor(request);
    await reports.report(body);
    return reply.code(204).send();
  });

  app.get(apiRoutes.adminQueue.path, async (request) => {
    const user = await admin(request);
    checkExpectedUser(request, user.id);
    return reports.queue();
  });

  app.delete<{ Params: { errorId: string } }>(
    apiRoutes.adminCloseError.path,
    async (request, reply) => {
      const user = await admin(request);
      checkExpectedUser(request, user.id);
      const id = parseId(request.params.errorId, 'errorId');
      await reports.closeError(id);
      return reply.code(204).send();
    },
  );

  app.post<{ Params: { postId: string } }>(apiRoutes.adminPost.path, async (request, reply) => {
    const user = await admin(request);
    checkExpectedUser(request, user.id);
    const id = parseId(request.params.postId, 'postId');
    const { action, createdAt } = parseBody(apiRoutes.adminPost.request, request.body);
    await reports.moderatePost(id, new Date(createdAt), action);
    return reply.code(204).send();
  });
}
