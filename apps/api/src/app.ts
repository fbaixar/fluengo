import type { apiRoutes } from '@fluengo/contracts';
import Fastify from 'fastify';
import type { z } from 'zod';

type Health = z.infer<typeof apiRoutes.health.response>;

export function buildApp(options: { logger?: boolean } = {}) {
  const app = Fastify({ logger: options.logger ?? false });
  app.get('/health', async (): Promise<Health> => ({ status: 'ok' }));
  return app;
}
