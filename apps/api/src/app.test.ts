import { healthResponseSchema } from '@fluengo/contracts';
import { expect, it, vi } from 'vitest';
import { startTestApp } from './testing.ts';

vi.setConfig({ testTimeout: 30_000 });

it('responde em /health e em /ready', async () => {
  const t = await startTestApp();
  const health = await t.request('GET', '/health');
  expect(health.status).toBe(200);
  expect(healthResponseSchema.parse(health.body)).toEqual({ status: 'ok' });
  expect((await t.request('GET', '/ready')).body).toEqual({ status: 'ok' });
  await t.close();
});
