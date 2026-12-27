// Ordem de travas no PostgreSQL. O PGlite tem uma só conexão, então isto só roda no CI.
import pg from 'pg';
import { expect, it, vi } from 'vitest';
import { createTestDatabase, startTestApp } from './testing.ts';

vi.setConfig({ testTimeout: 30_000 });

it.skipIf(!process.env.TEST_DATABASE_URL)(
  'confirmar um código não trava em cruz com quem mexe na conta',
  async () => {
    const database = await createTestDatabase();
    const t = await startTestApp({ database });
    const rival = new pg.Client({ connectionString: database.url });
    try {
      const email = 'ana@example.com';
      await t.register(email);
      const asked = await t.request('POST', '/account/password-reset', { body: { email } });
      const code = await t.codeFor(email);

      // Como a troca e a exclusão de conta: primeiro o usuário, depois os códigos.
      await rival.connect();
      await rival.query('begin');
      await rival.query('select id from users for update');
      const confirmed = t.request('POST', '/account/password-reset/confirm', {
        body: {
          requestId: asked.body.requestId,
          email,
          code,
          password: 'outra-senha-22',
          client: 'web',
        },
      });
      await vi.waitFor(
        async () => {
          const { rows } = await rival.query(
            "select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
          );
          expect(rows).not.toHaveLength(0);
        },
        { timeout: 15_000, interval: 100 },
      );
      await rival.query('delete from verification_codes');
      await rival.query('commit');

      expect((await confirmed).status).toBe(400);
    } finally {
      await rival.end();
      await t.close();
      await database.drop();
    }
  },
);
