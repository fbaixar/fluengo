// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryCaches } from '../testing/cacheStorage.ts';
import { courseDetail } from '../testing/lesson.ts';
import { createApi } from './client.ts';

const cacheable = (body: unknown, etag = '"a"') =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=60, must-revalidate',
      etag,
    },
  });

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cliente com o cache público do service worker', () => {
  it('guarda só catálogo público em Cache Storage e usa offline; nunca cria fluengo.course.v1', async () => {
    const storage = memoryCaches();
    vi.stubGlobal('caches', storage);
    const send = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/courses/en') return cacheable(courseDetail);
      if (url === '/api/review?course=en')
        return Response.json(
          { items: [] },
          { headers: { etag: '"r"', 'cache-control': 'public' } },
        );
      return cacheable({});
    });
    const api = createApi(send);
    expect(await api.course('en')).toEqual(courseDetail);
    expect(storage.entries()).toEqual({ 'fluengo-public-v1': ['/api/courses/en'] });
    expect(Object.keys(localStorage).filter((key) => key.startsWith('fluengo.course.v1.'))).toEqual(
      [],
    );

    // Revalida com ETag: 304 devolve o que estava guardado.
    const second = vi.fn<typeof fetch>(async () => new Response(null, { status: 304 }));
    expect(await createApi(second).course('en')).toEqual(courseDetail);
    expect(second).toHaveBeenCalledWith(
      '/api/courses/en',
      expect.objectContaining({ headers: { 'If-None-Match': '"a"' } }),
    );

    // Sem rede, curso em cache abre; progresso/revisão (privados) não entram no cache.
    const offlineSend = vi.fn<typeof fetch>(async () =>
      Promise.reject(new TypeError('Failed to fetch')),
    );
    const offline = createApi(offlineSend);
    expect(await offline.course('en')).toEqual(courseDetail);
    await expect(offline.progress('en')).rejects.toMatchObject({ kind: 'offline' });
    await expect(offline.reviewQueue('en')).rejects.toMatchObject({ kind: 'offline' });
    expect(storage.entries()).toEqual({ 'fluengo-public-v1': ['/api/courses/en'] });
  });

  it('ignora entradas estragadas do cache antigo de localStorage', async () => {
    localStorage.setItem('fluengo.course.v1.en', '{estragado');
    const send = vi.fn<typeof fetch>(async () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(createApi(send).course('en')).rejects.toMatchObject({ kind: 'offline' });
  });
});
