import { it, expect, vi } from 'vitest';
import { publicGet, readPublic } from './cache.ts';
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
