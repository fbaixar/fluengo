// Dúvidas da lição. Tudo exige conta; visitante recebe UNAUTHENTICATED.
import { apiRoutes } from '@fluengo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { authenticate, checkExpectedUser, parseBody } from '../account/routes.ts';
import type { Store } from '../account/store.ts';
import type { Config } from '../config.ts';
import { HttpError } from '../errors.ts';
import { responseLocale } from '../locale.ts';
import type { Questions } from './store.ts';

function idParam(value: unknown) {
  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) throw new HttpError('NOT_FOUND');
  return parsed.data.toLowerCase();
}

export function questionRoutes(
  app: FastifyInstance,
  options: { config: Config; store: Store; questions: Questions },
) {
  const { config, store, questions } = options;

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  async function reader(request: FastifyRequest) {
    const { user } = await authenticate(request, config, store);
    return user;
  }

  async function writer(request: FastifyRequest) {
    const { user } = await authenticate(request, config, store);
    checkExpectedUser(request, user.id);
    await store.limit('community', { ip: request.ip }, user.email);
    return user;
  }

  app.get<{ Params: { lessonId: string } }>(apiRoutes.questions.path, async (request, reply) => {
    const user = await reader(request);
    const { before } = parseBody(apiRoutes.questions.request, request.query);
    return questions.list(user.id, request.params.lessonId, before, responseLocale(reply));
  });

  app.post<{ Params: { lessonId: string } }>(apiRoutes.ask.path, async (request, reply) => {
    const user = await writer(request);
    const body = parseBody(apiRoutes.ask.request, request.body);
    return questions.ask(user.id, request.params.lessonId, body, responseLocale(reply));
  });

  app.post<{ Params: { questionId: string } }>(apiRoutes.reply.path, async (request, reply) => {
    const user = await writer(request);
    const body = parseBody(apiRoutes.reply.request, request.body);
    const questionId = idParam(request.params.questionId);
    return questions.reply(user.id, questionId, body, responseLocale(reply));
  });

  app.post<{ Params: { answerId: string } }>(apiRoutes.markHelped.path, async (request, reply) => {
    const user = await writer(request);
    const answerId = idParam(request.params.answerId);
    const answer = await questions.markHelped(user.id, answerId, responseLocale(reply));
    return { answer };
  });

  app.delete<{ Params: { postId: string } }>(apiRoutes.deletePost.path, async (request, reply) => {
    const user = await writer(request);
    await questions.deletePost(user.id, idParam(request.params.postId));
    return reply.code(204).send();
  });

  app.post<{ Params: { postId: string } }>(apiRoutes.reportPost.path, async (request, reply) => {
    const user = await writer(request);
    const { reason } = parseBody(apiRoutes.reportPost.request, request.body);
    await questions.reportPost(user.id, idParam(request.params.postId), reason);
    return reply.code(204).send();
  });
}
