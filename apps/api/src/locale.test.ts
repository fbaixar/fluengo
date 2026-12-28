import { join } from 'node:path';
import { expectedUserHeader } from '@fluengo/contracts';
import { loadCatalog } from './catalog.ts';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { startTestApp } from './testing.ts';
vi.setConfig({ testTimeout: 30000 });
const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
let t: Awaited<ReturnType<typeof startTestApp>>;
beforeAll(async () => {
  t = await startTestApp({ catalog });
}, 30000);
afterAll(async () => {
  await t.close();
});
const headers = { 'accept-language': 'es-MX' };
it.each([
  ['ES', 'es-CO'],
  ['fr', 'pt-BR'],
  ['pt;q=0.3, es-419', 'es-CO'],
  ['es;q=0', 'pt-BR'],
  ['pt-BR, es;q=0.5', 'pt-BR'],
])('negocia %s', async (value, locale) => {
  const r = await t.request('GET', '/unknown', { headers: { 'accept-language': value } });
  expect(r.headers.get('content-language')).toBe(locale);
  expect(r.headers.get('vary')).toContain('Accept-Language');
  expect(r.body.error).toEqual({
    code: 'NOT_FOUND',
    message: locale === 'es-CO' ? 'No encontramos eso.' : 'Não encontramos isso.',
  });
});
it('avisa nos dois idiomas quando a conta do navegador muda', async () => {
  const { cookie } = await t.register('changed@example.test');
  for (const [language, message] of [
    [{}, 'A conta deste navegador mudou.'],
    [headers, 'La cuenta de este navegador cambió.'],
  ] as const) {
    const r = await t.request('PUT', '/progress/weekly-goal', {
      cookie,
      headers: { ...language, [expectedUserHeader]: 'guest' },
      body: { course: 'en', days: 3 },
    });
    expect(r.status).toBe(409);
    expect(r.body.error).toEqual({ code: 'ACCOUNT_CHANGED', message });
  }
});
it('traduz os três e-mails e as respostas privadas sem alterar o padrão', async () => {
  const email = 'locale@example.test';
  const { cookie } = await t.register(email);
  expect((await t.mailTo(email))?.text).toContain('Até já');
  for (const [path, to, subject] of [
    ['registration', 'new@example.test', 'Tu código para entrar a Fluengo'],
    ['registration', email, 'Ya tienes una cuenta en Fluengo'],
    ['password-reset', email, 'Tu código para crear una contraseña nueva'],
  ] as const) {
    const r = await t.request('POST', '/account/' + path, { headers, body: { email: to } });
    expect(r.status).toBe(202);
    const mail = await t.mailTo(to);
    expect(mail?.subject).toBe(subject);
    expect(mail?.text).toContain('Nos vemos pronto,');
    if (to !== email || path === 'password-reset') expect(mail?.text).toMatch(/\d{6}.*15 minutos/);
  }
  for (const path of ['/shop', '/progress?course=en', '/progress/summary', '/flui']) {
    const pt = await t.request('GET', path, { cookie });
    expect(pt.headers.get('content-language')).toBe('pt-BR');
    const tag = pt.headers.get('etag')!;
    expect(tag).toBeTruthy();
    const r = await t.request('GET', path, {
      cookie,
      headers: { ...headers, 'if-none-match': tag },
    });
    expect(r.status).toBe(200);
    expect(r.headers.get('etag')).not.toBe(tag);
    expect(
      (await t.request('GET', path, { cookie, headers: { 'if-none-match': tag } })).status,
    ).toBe(304);
    expect(r.headers.get('content-language')).toBe('es-CO');
    expect(r.headers.get('vary')).toContain('Accept-Language');
    expect(r.headers.get('cache-control')).toBe('no-store');
    if (path === '/flui') expect(r.body.displayName).toBe('Mi-Flui');
    else expect(r.text).toContain(path === '/shop' ? 'Arándanos' : 'Primera lección');
  }
  expect((await t.request('GET', '/shop', { cookie })).text).toContain('Mirtilos');
  const lessonId = catalog.course('en')!.body.units[0]!.lessons[0]!.id;
  const completed = await t.request('POST', '/progress/lessons', {
    cookie,
    body: {
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      lessonId,
      lessonVersion: catalog.lesson(lessonId)!.body.version,
    },
  });
  expect(completed.status).toBe(200);
  const purchase = await t.request('POST', '/shop/purchases', {
    cookie,
    headers,
    body: { eventId: randomUUID(), occurredAt: new Date().toISOString(), itemId: 'mirtilos' },
  });
  expect(purchase.body.displayName).toBe('Mi-Flui');
  const r = await t.request('PUT', '/flui/name', {
    cookie,
    headers,
    body: { eventId: randomUUID(), occurredAt: new Date().toISOString(), name: 'x' },
  });
  expect(r.body.error).toEqual({
    code: 'NAME_REFUSED',
    message: 'Elige un nombre de 2 a 12 letras.',
  });
});
