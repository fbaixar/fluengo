// Correção de fala para quem não a faz no aparelho (o aplicativo Android).
import { join } from 'node:path';
import { apiErrorSchema, apiRoutes, type Step } from '@fluengo/contracts';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { startTestApp, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const lessonId = 'en-pre-a1-u01-l01';
const { lesson, version } = catalog.lesson(lessonId)!.body;
const speak = lesson.steps.find((step) => step.type === 'speak') as Extract<
  Step,
  { type: 'speak' }
>;
const other = lesson.steps.find((step) => step.type === 'teach')!;

let api: TestApp;
beforeAll(async () => {
  api = await startTestApp({ catalog });
});
afterAll(() => api.close());

/** Como o aplicativo manda: sem cookie, sem token e sem `Origin`. */
const grade = (body: object) =>
  api.request('POST', '/grade/speech', { body, origin: null });
const spoken = { lessonId, lessonVersion: version, stepId: speak.id, transcript: speak.target };

describe('POST /grade/speech', () => {
  it('corrige a transcrição pela mesma regra do progresso, sem conta', async () => {
    const right = await grade(spoken);
    expect(right.status).toBe(200);
    expect(apiRoutes.gradeSpeech.response.parse(right.body)).toEqual({ result: 'correct' });
    expect(right.headers.get('cache-control')).toBe('no-store');

    const wrong = await grade({ ...spoken, transcript: 'something else entirely' });
    expect(wrong.body).toEqual({ result: 'incorrect' });
  });

  it('recusa lição que mudou, passo que não é de fala e corpo inválido', async () => {
    const code = (reply: Awaited<ReturnType<typeof grade>>) =>
      apiErrorSchema.parse(reply.body).error.code;
    expect(code(await grade({ ...spoken, lessonVersion: '0'.repeat(64) }))).toBe('LESSON_CHANGED');
    expect(code(await grade({ ...spoken, lessonId: 'nao-existe' }))).toBe('NOT_FOUND');
    expect(code(await grade({ ...spoken, stepId: 's99' }))).toBe('NOT_FOUND');
    expect(code(await grade({ ...spoken, stepId: other.id }))).toBe('VALIDATION_FAILED');
    expect(code(await grade({ ...spoken, transcript: '   ' }))).toBe('VALIDATION_FAILED');
    expect(code(await grade({ ...spoken, target: 'x' }))).toBe('VALIDATION_FAILED');
  });

  it('limita os pedidos de um mesmo IP e libera depois de um minuto', async () => {
    api.advance(120);
    let last = await grade(spoken);
    for (let n = 0; n < 60 && last.status === 200; n++) last = await grade(spoken);
    expect(last.status).toBe(429);
    expect(last.headers.get('retry-after')).toBe('60');
    api.advance(61);
    expect((await grade(spoken)).status).toBe(200);
  });
});
