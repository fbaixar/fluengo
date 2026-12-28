// Teste de nível: funciona sem conta. Com sessão, a tentativa fica presa à pessoa.
import { apiRoutes } from '@fluengo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { checkExpectedUser, parseBody, sessionToken } from '../account/routes.ts';
import type { Store } from '../account/store.ts';
import type { Config } from '../config.ts';
import type { Placement } from './store.ts';

export function placementRoutes(
  app: FastifyInstance,
  options: { config: Config; store: Store; placement: Placement },
) {
  const { config, store, placement } = options;

  /** Sessão vencida ou inválida vale como visitante, em vez de barrar o teste. */
  async function visitor(request: FastifyRequest) {
    const token = sessionToken(request, config);
    const userId = token ? (await store.userByToken(token))?.id : undefined;
    checkExpectedUser(request, userId);
    return userId;
  }

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.post(apiRoutes.startPlacement.path, async (request) => {
    await store.limitIp('placement-start', request.ip);
    const { course } = parseBody(apiRoutes.startPlacement.request, request.body);
    return placement.start(await visitor(request), course);
  });

  app.post(apiRoutes.answerPlacement.path, async (request) => {
    await store.limitIp('placement-answer', request.ip);
    const body = parseBody(apiRoutes.answerPlacement.request, request.body);
    return placement.answer(await visitor(request), body);
  });
}
