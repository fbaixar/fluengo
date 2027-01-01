// Perfil público e ranking da semana. Tudo exige conta e fica fora de cache.
import { apiRoutes } from '@fluengo/contracts';
import type { FastifyInstance } from 'fastify';
import { authenticate, checkExpectedUser, parseBody } from '../account/routes.ts';
import type { Store } from '../account/store.ts';
import type { Config } from '../config.ts';
import { responseLocale } from '../locale.ts';
import { HttpError } from '../errors.ts';
import type { Profiles } from './profile.ts';
import type { Ranking } from './ranking.ts';

export function communityRoutes(
  app: FastifyInstance,
  options: { config: Config; store: Store; profiles: Profiles; ranking: Ranking },
) {
  const { config, store, profiles, ranking } = options;

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.get(apiRoutes.profile.path, async (request, reply) => {
    const { user } = await authenticate(request, config, store);
    checkExpectedUser(request, user.id);
    return profiles.of(user.id, responseLocale(reply));
  });

  app.put(apiRoutes.setProfile.path, async (request, reply) => {
    const { user } = await authenticate(request, config, store);
    checkExpectedUser(request, user.id);
    const body = parseBody(apiRoutes.setProfile.request, request.body);
    return profiles.set(user.id, body, responseLocale(reply));
  });

  app.get(apiRoutes.ranking.path, async (request, reply) => {
    const { user } = await authenticate(request, config, store);
    checkExpectedUser(request, user.id);
    const query = parseBody(apiRoutes.ranking.request, request.query);
    if (query.language === 'it' && process.env.FLUENGO_ITALIAN !== '1')
      throw new HttpError('VALIDATION_FAILED', { fields: ['language'] });
    return ranking.week(user.id, query, responseLocale(reply));
  });
}
