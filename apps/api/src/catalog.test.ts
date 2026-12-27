import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  apiErrorSchema,
  courseDetailResponseSchema,
  coursesResponseSchema,
  lessonResponseSchema,
} from '@fluengo/contracts';
import { sampleSteps } from '@fluengo/contracts/fixtures';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { startTestApp, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const course = {
  id: 'en',
  title: 'Inglês',
  from: 'pt-BR',
  locale: 'en-US',
  levels: ['pre-a1'],
};
const unit = {
  id: 'en-pre-a1-u01',
  course: 'en',
  level: 'pre-a1',
  order: 1,
  title: 'Primeiras conversas',
  goal: 'Cumprimentar.',
  lessons: ['en-pre-a1-u01-l01'],
};
const lesson = {
  id: 'en-pre-a1-u01-l01',
  unitId: unit.id,
  order: 1,
  title: 'Oi e tchau',
  goal: 'Cumprimentar.',
  minutes: 4,
  review: 'draft',
  vocabulary: ['hello', 'bye', 'thanks', 'please', 'name'].map((word) => ({
    id: `en-${word}`,
    target: word,
    pt: `pt ${word}`,
    example: word,
    examplePt: word,
  })),
  steps: [...Object.values(sampleSteps), sampleSteps.teach].map((step, i) => ({
    ...step,
    id: `s${String(i + 1).padStart(2, '0')}`,
  })),
};
const files = {
  'en/course.json': course,
  'en/pre-a1/unit-01/unit.json': unit,
  'en/pre-a1/unit-01/lesson-01.json': lesson,
};

const made: string[] = [];
function content(entries: Record<string, unknown>): string {
  const root = mkdtempSync(join(tmpdir(), 'fluengo-content-'));
  made.push(root);
  for (const [path, value] of Object.entries(entries)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof value === 'string' ? value : JSON.stringify(value));
  }
  return root;
}
afterAll(() => {
  for (const root of made) rmSync(root, { recursive: true, force: true });
});

describe('catálogo por HTTP', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await startTestApp({ catalog: loadCatalog(content(files)) });
  });
  afterAll(async () => {
    await t.close();
  });

  it('serve cursos, unidades e a lição completa com o hash da versão', async () => {
    const courses = await t.request('GET', '/courses');
    expect(coursesResponseSchema.parse(courses.body).courses).toEqual([course]);
    const detail = courseDetailResponseSchema.parse((await t.request('GET', '/courses/en')).body);
    expect(detail.units[0]!.lessons).toEqual([expect.objectContaining({ id: lesson.id })]);
    expect(detail.units[0]!.lessons[0]).not.toHaveProperty('steps');
    const full = lessonResponseSchema.parse((await t.request('GET', `/lessons/${lesson.id}`)).body);
    expect(full.lesson.steps).toHaveLength(10);
  });

  it.each(['/courses', '/courses/en', `/lessons/${lesson.id}`])(
    'usa ETag e cache em %s',
    async (path) => {
      const first = await t.request('GET', path);
      const etag = first.headers.get('etag')!;
      expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
      expect(first.headers.get('cache-control')).toBe('public, max-age=60, must-revalidate');
      const again = await t.request('GET', path, { headers: { 'if-none-match': etag } });
      expect(again.status).toBe(304);
      expect(again.text).toBe('');
      const weak = await t.request('GET', path, { headers: { 'if-none-match': `W/${etag}` } });
      expect(weak.status).toBe(304);
      const stale = await t.request('GET', path, { headers: { 'if-none-match': '"antigo"' } });
      expect(stale.status).toBe(200);
    },
  );

  it('o ETag da lição é a versão, que muda com o conteúdo', async () => {
    const reply = await t.request('GET', `/lessons/${lesson.id}`);
    expect(reply.headers.get('etag')).toBe(`"${reply.body.version}"`);
    const changed = loadCatalog(
      content({ ...files, 'en/pre-a1/unit-01/lesson-01.json': { ...lesson, minutes: 5 } }),
    );
    expect(changed.lesson(lesson.id)!.body.version).not.toBe(reply.body.version);
  });

  it.each(['/courses/fr', '/lessons/nada', '/courses/__proto__'])('404 em %s', async (path) => {
    const reply = await t.request('GET', path);
    expect(reply.status).toBe(404);
    expect(apiErrorSchema.parse(reply.body).error.code).toBe('NOT_FOUND');
  });
});

describe('conteúdo inválido impede a partida', () => {
  const lessonFile = 'en/pre-a1/unit-01/lesson-01.json';
  const broken = (change: object) => ({ ...files, [lessonFile]: { ...lesson, ...change } });
  const [first, ...others] = lesson.steps;
  it.each<[string, Record<string, unknown>, RegExp]>([
    ['JSON quebrado', { ...files, [lessonFile]: '{' }, /lesson-01\.json: JSON inválido/],
    ['fora do contrato', { ...files, [lessonFile]: { ...lesson, extra: 1 } }, /lesson-01\.json/],
    ['lição que falta', { 'en/course.json': course, 'en/pre-a1/unit-01/unit.json': unit }, /l01/],
    ['lição repetida', { ...files, 'en/pre-a1/unit-01/lesson-02.json': lesson }, /lesson-02/],
    [
      'resposta que não é uma opção',
      broken({
        steps: lesson.steps.map((step) => (step.id === 's04' ? { ...step, answerId: 'z' } : step)),
      }),
      /s04.*answerId/,
    ],
    ['id de passo repetido', broken({ steps: [first, first, ...others.slice(1)] }), /s01/],
    ['lição sem passos', broken({ steps: [] }), /10 a 14 passos/],
    [
      'lição fora da unidade',
      {
        ...files,
        'en/pre-a1/unit-01/lesson-02.json': { ...lesson, id: 'en-pre-a1-u01-l02' },
      },
      /lesson-02/,
    ],
    [
      'unidade sem curso',
      { 'en/pre-a1/unit-01/unit.json': unit, [lessonFile]: lesson },
      /course\.json/,
    ],
  ])('%s', (_, entries, message) => {
    expect(() => loadCatalog(content(entries))).toThrow(message);
  });

  it('pasta vazia é um catálogo vazio', () => {
    expect(loadCatalog(content({})).courses().body.courses).toEqual([]);
  });
});

describe('histórias no catálogo', () => {
  it('conhece cada história pelo id dela, só no curso dela', () => {
    const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
    expect(catalog.story('en', 'en-story-where-is-my-key')).toBe(true);
    expect(catalog.story('es-CO', 'en-story-where-is-my-key')).toBe(false);
    expect(catalog.story('en', 'where-is-my-key')).toBe(false);
  });
});
