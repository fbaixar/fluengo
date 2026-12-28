import { afterEach, it, expect, vi } from 'vitest';
import { memoryCaches } from '../testing/cacheStorage.ts';
import { publicGet, readPublic } from './cache.ts';

afterEach(() => vi.unstubAllGlobals());
it('limita o cache ao catálogo público', () => {
  [
    'session',
    'progress',
    'shop',
    'reviews',
    'account/export',
    'courses/en/progress',
    'courses?user=1',
  ].forEach((path) => expect(publicGet('/api/' + path, 'GET')).toBe(false));
  expect(publicGet('/api/lessons/a', 'POST')).toBe(false);
  ['courses?from=pt-BR', 'courses/en', 'courses/en/stories', 'stories/a', 'lessons/b'].forEach(
    (path) => expect(publicGet('/api/' + path, 'GET')).toBe(true),
  );
});
it('revalida por URL completa e sobrevive a cota cheia e queda de rede', async () => {
  const url = '/api/courses?from=es';
  const old = () => Response.json({ courses: [] }, { headers: { etag: '"a"' } });
  const match = vi.fn(async () => old());
  const put = vi.fn().mockRejectedValue(new DOMException('', 'QuotaExceededError'));
  vi.stubGlobal('caches', { open: async () => ({ match, put }) });
  try {
    const send = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockRejectedValueOnce(Error())
      .mockResolvedValueOnce(
        Response.json({}, { headers: { 'cache-control': 'public', etag: '"b"' } }),
      );
    expect((await readPublic(url, {}, send)).status).toBe(200);
    expect(match).toHaveBeenCalledWith(url);
    expect(send).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ credentials: 'omit', headers: { 'If-None-Match': '"a"' } }),
    );
    expect((await readPublic(url, {}, send)).status).toBe(200);
    expect((await readPublic(url, {}, send)).status).toBe(200);
    expect(put).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('separa as listas por idioma na URL completa e avisa quando a outra não foi guardada', async () => {
  const storage = memoryCaches();
  vi.stubGlobal('caches', storage);
  const answer = (from: string) =>
    Response.json(
      { courses: [{ id: from === 'pt-BR' ? 'en' : 'en-es' }] },
      {
        headers: {
          'content-type': 'application/json',
          'cache-control': 'public, max-age=60',
          etag: `"${from}"`,
        },
      },
    );
  let online = true;
  const send = vi.fn(async (input: RequestInfo | URL) => {
    if (!online) throw new TypeError('Failed to fetch');
    return answer(new URL(String(input), 'http://x').searchParams.get('from') ?? '');
  });
  const ptUrl = '/api/courses?from=pt-BR';
  const esUrl = '/api/courses?from=es-CO';
  expect(await (await readPublic(ptUrl, {}, send)).json()).toEqual({
    courses: [{ id: 'en' }],
  });
  expect(await (await readPublic(esUrl, {}, send)).json()).toEqual({
    courses: [{ id: 'en-es' }],
  });
  expect(storage.entries()).toEqual({
    'fluengo-public-v1': [esUrl, ptUrl].sort(),
  });

  online = false;
  expect(await (await readPublic(ptUrl, {}, send)).json()).toEqual({
    courses: [{ id: 'en' }],
  });
  expect(await (await readPublic(esUrl, {}, send)).json()).toEqual({
    courses: [{ id: 'en-es' }],
  });

  const cache = await storage.open('fluengo-public-v1');
  await cache.delete(esUrl);
  expect(await (await readPublic(ptUrl, {}, send)).json()).toEqual({
    courses: [{ id: 'en' }],
  });
  await expect(readPublic(esUrl, {}, send)).rejects.toThrow();
});
