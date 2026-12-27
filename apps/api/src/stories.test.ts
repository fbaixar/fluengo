import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  apiErrorSchema,
  storiesResponseSchema,
  storyResponseSchema,
  type Story,
} from '@fluengo/contracts';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { startTestApp, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Sem quantidade nem título fixos: o que vale é o que estiver publicado em content/.
const root = join(import.meta.dirname, '../../../content');
const published = (course: string): Story[] =>
  readdirSync(join(root, course, 'stories'))
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(join(root, course, 'stories', name), 'utf8')) as Story);

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp({ catalog: loadCatalog(root) });
});
afterAll(async () => {
  await t.close();
});

describe.each(['en', 'es-CO'])('histórias de %s', (course) => {
  it('lista o resumo de todas as publicadas, da mais fácil à mais difícil', async () => {
    const reply = await t.request('GET', `/courses/${course}/stories`);
    expect(reply.status).toBe(200);
    const { stories } = storiesResponseSchema.parse(reply.body);
    expect(stories.map((s) => s.id).sort()).toEqual(
      published(course)
        .map((s) => s.id)
        .sort(),
    );
    const units = (await t.request('GET', `/courses/${course}`)).body.units as { id: string }[];
    const positions = stories.map((s) => units.findIndex((u) => u.id === s.fromUnitId));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('serve cada história inteira, com a versão que vale de ETag', async () => {
    for (const story of published(course)) {
      const reply = await t.request('GET', `/stories/${story.id}`);
      expect(reply.status).toBe(200);
      const body = storyResponseSchema.parse(reply.body);
      expect(body.story).toEqual(story);
      expect(reply.headers.get('etag')).toBe(`"${body.version}"`);
    }
  });
});

describe('cache e erros', () => {
  it('usa o mesmo cache do catálogo de lições', async () => {
    const [story] = published('en');
    for (const path of ['/courses/en/stories', `/stories/${story!.id}`]) {
      const first = await t.request('GET', path);
      expect(first.headers.get('cache-control')).toBe('public, max-age=60, must-revalidate');
      const etag = first.headers.get('etag')!;
      expect(etag).toMatch(/^"[0-9a-f]{64}"$/);
      const again = await t.request('GET', path, { headers: { 'if-none-match': etag } });
      expect(again.status).toBe(304);
      expect(again.text).toBe('');
    }
  });

  it.each(['/courses/fr/stories', '/courses/__proto__/stories', '/stories/inventada'])(
    '404 em %s',
    async (path) => {
      const reply = await t.request('GET', path);
      expect(reply.status).toBe(404);
      expect(apiErrorSchema.parse(reply.body).error.code).toBe('NOT_FOUND');
    },
  );
});
