import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const config = (file) => readFileSync(new URL('../../infra/' + file, import.meta.url), 'utf8');
const caddy = config('Caddyfile');
const compose = config('compose.yml');

test('a política do site limita scripts, formulários e incorporação', () => {
  const policy = caddy.match(/Content-Security-Policy "([^"]+)"/)[1].split('; ');
  for (const rule of [
    "script-src 'self'",
    "script-src-attr 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "connect-src 'self'",
  ]) {
    assert.ok(policy.includes(rule), rule);
  }
});

test('a API web e a do Android compartilham as restrições de resposta', () => {
  assert.match(caddy, /header User-Agent okhttp\/\*/);
  assert.match(caddy, /rewrite @app \/api\{uri\}/);
  assert.ok(caddy.includes('not path /api/* /audio/* /assets/* /baixar/*'));
  const proxy = caddy.match(/reverse_proxy api:3000 \{([^]*?)\n\s*\}/)[1];
  for (const rule of [
    'header_down Cross-Origin-Resource-Policy same-origin',
    'header_down -Access-Control-Allow-Origin',
    'header_down -Access-Control-Allow-Credentials',
  ]) {
    assert.ok(proxy.includes(rule), rule);
  }
});

test('só o Caddy publica portas e todos os serviços restringem privilégios', () => {
  assert.equal(compose.match(/^ {4}ports:/gm)?.length, 1);
  assert.match(compose, /^ {2}caddy:\s*\n(?: {4}.*\n)*? {4}ports:/m);
  assert.match(config('compose.proxy.yml'), /ports: !reset \[\]/);
  assert.match(compose, /internal: true/);
  assert.equal(compose.match(/cap_drop: \[ALL\]/g)?.length, 4);
  assert.equal(compose.match(/read_only: true/g)?.length, 4);
  assert.equal(compose.match(/no-new-privileges:true/g)?.length, 4);
  assert.match(config('Dockerfile'), /^USER 1000:1000$/m);
});
