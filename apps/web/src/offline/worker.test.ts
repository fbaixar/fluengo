/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { it, expect, vi } from 'vitest';
it('deixa a API, HEAD do ScreenBoundary e POST fora do worker e espera o toque', () => {
  const events: Record<string, (e: unknown) => void> = {};
  const skipWaiting = vi.fn();
  const self = {
    location: { origin: 'https://example.org' },
    skipWaiting,
    addEventListener: (key: string, handler: (e: unknown) => void) => (events[key] = handler),
  };
  runInNewContext(readFileSync(new URL('./worker.js', import.meta.url), 'utf8'), {
    self,
    URL,
    FILES: ['/index.html'],
    VERSION: 'test',
    DISABLED: false,
  });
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
