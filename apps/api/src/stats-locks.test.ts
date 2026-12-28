// Contagem da estatística em PostgreSQL real. O PGlite tem uma só conexão: isto só roda no CI.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';
import { expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { serverDay } from './device/day.ts';
import { createTestDatabase, startTestApp } from './testing.ts';

vi.setConfig({ testTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const courses = catalog
  .allCourses()
  .body.courses.slice(0, 2)
  .map(({ id }) => {
    const lessonId = catalog.course(id)!.body.units[0]!.lessons[0]!.id;
    return { course: id, lessonId, version: catalog.lesson(lessonId)!.body.version };
  });

it.skipIf(!process.env.TEST_DATABASE_URL)(
  'dois aparelhos com cursos em ordem inversa não travam em cruz na contagem',
  async () => {
    const [a, b] = courses as [(typeof courses)[0], (typeof courses)[0]];
    const database = await createTestDatabase();
    const warnings: string[] = [];
    const t = await startTestApp({
      database,
      catalog,
      logStream: { write: (line) => void warnings.push(line) },
    });
    // Cada rival segura o contador de um curso: os dois pedidos ficam parados no primeiro que
    // pegam e, soltos juntos, só travam em cruz se pegarem em ordens diferentes.
    const rivals = [a, b].map(() => new pg.Client({ connectionString: database.url }));
    // Fora de transação: dentro de uma, `pg_stat_activity` não se atualiza.
    const watcher = new pg.Client({ connectionString: database.url });
    try {
      await watcher.connect();
      const devices = [];
      for (let i = 0; i < 2; i++) {
        const reply = await t.request('POST', '/device/registration', {
          body: { client: 'web', appVersion: '1.0.0', locale: 'pt-BR' },
        });
        await t.request('PUT', '/device/consent', {
          body: { statistics: { granted: true, textVersion: '1' } },
          cookie: reply.cookie,
        });
        devices.push({ cookie: reply.cookie!, visit: reply.body.visit as string });
      }
      const day = serverDay(new Date());
      for (const [index, rival] of rivals.entries()) {
        await rival.connect();
        const { course } = courses[index]!;
        await rival.query('insert into daily_lessons values ($1, $2, 0)', [day, course]);
        await rival.query('begin');
        await rival.query('select 1 from daily_lessons where course = $1 for update', [course]);
      }

      const at = Date.now();
      const sent = devices.map((device, index) => {
        const order = index === 0 ? [a, b] : [b, a];
        return t.request('POST', '/progress/sync', {
          body: {
            events: order.map((item, position) => ({
              kind: 'lessonCompleted',
              eventId: randomUUID(),
              lessonId: item.lessonId,
              lessonVersion: item.version,
              occurredAt: new Date(at - 1000 + position).toISOString(),
            })),
          },
          cookie: device.cookie,
          headers: {
            'x-fluengo-expected-user': 'guest',
            'x-fluengo-visit': device.visit,
          },
        });
      });
      await vi.waitFor(
        async () => {
          const { rows } = await watcher.query(
            "select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'",
          );
          expect(rows).toHaveLength(2);
        },
        { timeout: 20_000, interval: 100 },
      );
      await Promise.all(rivals.map((rival) => rival.query('commit')));
      for (const reply of await Promise.all(sent)) expect(reply.status).toBe(200);

      expect(warnings.filter((line) => line.includes('estatística não registrada'))).toEqual([]);
      const { rows } = await rivals[0]!.query('select completed from daily_lessons');
      expect(rows.map((row) => row.completed)).toEqual([2, 2]);
    } finally {
      await Promise.all([watcher, ...rivals].map((client) => client.end()));
      await t.close();
      await database.drop();
    }
  },
);
