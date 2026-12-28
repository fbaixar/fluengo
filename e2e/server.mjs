import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { openDatabase } from '../apps/api/src/db/client.ts';
import { loadConfig } from '../apps/api/src/config.ts';
import { loadCatalog } from '../apps/api/src/catalog.ts';
import { buildApp } from '../apps/api/src/app.ts';

export async function run(fn) {
  const db = await openDatabase();
  let api, site, browser;
  try {
    await db.migrate();
    const config = loadConfig({ CONVERSATION_PROVIDER: 'fake' });
    config.production = true;
    const mail = [],
      logs = [],
      time = { offset: 0 };
    api = buildApp({
      now: () => new Date(Date.now() + time.offset),
      config,
      db,
      catalog: loadCatalog(config.contentDir),
      mailer: {
        async send(m) {
          mail.push(m);
        },
      },
      logger: {
        stream: {
          write(line) {
            logs.push(line);
          },
        },
      },
    });
    const target = await api.listen({ host: '127.0.0.1', port: 0 });
    const headers = Object.fromEntries(
      [...readFileSync('infra/Caddyfile', 'utf8').matchAll(/^\s*([\w-]+) "(.+)"$/gm)].map(
        ([, k, v]) => [k, v],
      ),
    );
    site = await preview({
      root: 'apps/web',
      configFile: false,
      envDir: false,
      preview: {
        host: '127.0.0.1',
        port: 0,
        headers,
        proxy: { '/api': { target, rewrite: (path) => path.slice(4) } },
      },
    });
    const url = 'http://127.0.0.1:' + site.httpServer.address().port;
    config.origins = [url];
    browser = await chromium.launch();
    await fn({ browser, url, db, mail, logs, time });
  } finally {
    await browser?.close();
    await site?.close();
    await api?.close();
    await db.close();
  }
}
