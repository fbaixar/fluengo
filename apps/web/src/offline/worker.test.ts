/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { it, expect, vi } from 'vitest';

function loadWorker(
  overrides: { caches?: unknown; clients?: unknown; disabled?: boolean; fetch?: unknown } = {},
) {
  const events: Record<string, (e: unknown) => void> = {};
  const skipWaiting = vi.fn();
  const self = {
    location: { origin: 'https://example.org' },
    skipWaiting,
    registration: { unregister: vi.fn(async () => true) },
    clients: overrides.clients ?? { matchAll: vi.fn(async () => []), claim: vi.fn() },
    addEventListener: (key: string, handler: (e: unknown) => void) => (events[key] = handler),
  };
  runInNewContext(readFileSync(new URL('./worker.js', import.meta.url), 'utf8'), {
    self,
    URL,
    FILES: ['/index.html'],
    VERSION: 'test',
    fetch: overrides.fetch,
    DISABLED: overrides.disabled ?? false,
    caches: overrides.caches ?? {
      keys: vi.fn(async () => []),
      delete: vi.fn(async () => true),
      open: vi.fn(),
      match: vi.fn(),
    },
  });
  return { events, skipWaiting, self };
}

it('na troca de versão recarrega as abas, menos a que está numa lição', async () => {
  const navigate = vi.fn(async () => null);
  const lesson = vi.fn(async () => null);
  const caches = {
    keys: vi.fn(async () => ['fluengo-shell-antigo']),
    delete: vi.fn(async () => true),
  };
  const clients = {
    matchAll: vi.fn(async () => [
      { url: 'https://example.org/curso/en', navigate },
      { url: 'https://example.org/curso/en/licao/x', navigate: lesson },
      { url: 'https://example.org/nivel/en', navigate: lesson },
    ]),
    claim: vi.fn(),
  };
  const { events } = loadWorker({ caches, clients });
  let work: Promise<unknown> | undefined;
  events.activate!({ waitUntil: (promise: Promise<unknown>) => (work = promise) });
  await work;
  expect(navigate).toHaveBeenCalledWith('https://example.org/curso/en');
  expect(lesson).not.toHaveBeenCalled();
  // A casca antiga fica enquanto houver uma lição aberta.
  expect(caches.delete).not.toHaveBeenCalledWith('fluengo-shell-antigo');
});

it('as páginas em inglês vêm do servidor, não da casca do app', () => {
  const fetch = vi.fn(() => Promise.resolve({}));
  const { events, self } = loadWorker({ fetch });
  for (const path of ['/en', '/en/faq', '/en/learn-spanish']) {
    const request = { method: 'GET', url: self.location.origin + path, mode: 'navigate' };
    events.fetch!({ request, respondWith: vi.fn() });
    expect(fetch).toHaveBeenLastCalledWith(request);
  }
});

it('deixa a API, HEAD do ScreenBoundary e POST fora do worker', () => {
  const { events, skipWaiting, self } = loadWorker();
  const respondWith = vi.fn();
  [
    ['GET', '/api/session'],
    // A conversa nunca entra no cache.
    ['GET', '/api/conversation/status'],
    ['POST', '/api/conversation/turns'],
    ['POST', '/api/conversation/summary'],
    ['POST', '/'],
    ['HEAD', '/curso/en'],
  ].forEach(([method, path]) =>
    events.fetch!({
      request: { method, url: self.location.origin + path, mode: 'navigate' },
      respondWith,
    }),
  );
  expect(respondWith).not.toHaveBeenCalled();
  expect(skipWaiting).not.toHaveBeenCalled();
  events.message!({ data: 'activate' });
  expect(skipWaiting).toHaveBeenCalledOnce();
});

it('apaga a cópia pública antiga ao ativar, mesmo com outra aba aberta', async () => {
  const remove = vi.fn(async () => true);
  const caches = {
    keys: vi.fn(async () => ['fluengo-public-v1', 'fluengo-shell-atual', 'fluengo-shell-antigo']),
    delete: remove,
  };
  const clients = {
    matchAll: vi.fn(async () => [{ url: 'https://example.org/curso/en/licao/x' }]),
    claim: vi.fn(),
  };
  const { events } = loadWorker({ caches, clients });
  events.message!({ data: 'activate' });
  let work: Promise<unknown> | undefined;
  events.activate!({ waitUntil: (promise: Promise<unknown>) => (work = promise) });
  await work;
  expect(remove).toHaveBeenCalledWith('fluengo-public-v1');
  // A casca antiga fica para a outra aba até ela atualizar.
  expect(remove).not.toHaveBeenCalledWith('fluengo-shell-antigo');
  expect(remove).not.toHaveBeenCalledWith('fluengo-shell-atual');
});
