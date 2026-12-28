// Monta a API a partir do ambiente e começa a escutar.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyServerOptions } from 'fastify';
import { createStore } from './account/store.ts';
import { buildApp } from './app.ts';
import { loadCatalog } from './catalog.ts';
import { loadConfig, type Env } from './config.ts';
import { openDatabase } from './db/client.ts';
import { fileMailer, smtpMailer } from './mail.ts';

export async function start(env: Env, options: { logger?: FastifyServerOptions['logger'] } = {}) {
  const config = loadConfig(env);
  if (config.contentRequired && !existsSync(config.contentDir)) {
    throw new Error('Configuração inválida: CONTENT_DIR não existe');
  }
  const catalog = loadCatalog(config.contentDir);
  const db = await openDatabase({
    databaseUrl: config.databaseUrl,
    dataDir: join(config.dataDir, 'pglite'),
  });
  try {
    // No PGlite de desenvolvimento migramos sozinhos; no PostgreSQL, só pelo comando próprio.
    if (!config.databaseUrl) await db.migrate();
    const app = buildApp({
      config,
      db,
      catalog,
      mailer: config.smtp ? smtpMailer(config.smtp) : fileMailer(join(config.dataDir, 'emails')),
      logger: options.logger ?? true,
    });
    app.addHook('onClose', () => db.close());
    const url = await app.listen({ host: config.host, port: config.port });
    if (catalog.allCourses().body.courses.length === 0) app.log.warn('catálogo vazio');
    void createStore(db.orm, () => new Date())
      .purgeExpired(config.deviceIdleDays)
      .catch(() => app.log.warn('limpeza inicial não executada'));
    return { url, close: () => app.close() };
  } catch (error) {
    await db.close();
    throw error;
  }
}
