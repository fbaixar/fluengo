import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  accountDevicesResponseSchema,
  accountExportResponseSchema,
  deviceExportResponseSchema,
  deviceRegistrationResponseSchema,
  progressSummaryResponseSchema,
  syncResponseSchema,
} from '@fluengo/contracts';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCatalog } from './catalog.ts';
import { devices as deviceTable } from './db/schema.ts';
import { deviceStats } from './device/stats.ts';
import { createDevices } from './device/store.ts';
import { sha256 } from './security.ts';
import { createTestDatabase, startTestApp, type TestApp, type TestDatabase } from './testing.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const catalog = loadCatalog(join(import.meta.dirname, '../../../content'));
const unit = catalog.course('en')!.body.units.find((u) => u.id === 'en-pre-a1-u01')!;
const [first, second] = unit.lessons.map((lesson) => lesson.id) as [string, string];
const DAY = 86_400;

let database: TestDatabase;
let t: TestApp;

beforeAll(async () => {
  database = await createTestDatabase();
  t = await startTestApp({ database, catalog });
});
afterAll(async () => {
  await t.close();
  await database.drop();
});
beforeEach(async () => {
  await t.reset();
});

const info = { appVersion: '1.0.0', locale: 'pt-BR' };
const code = (reply: { status: number; body: { error?: { code: string } } }) => [
  reply.status,
  reply.body?.error?.code,
];

/** Um navegador: guarda o cookie do aparelho e, se entrar, o da conta. */
async function browser() {
  const reply = await t.request('POST', '/device/registration', {
    body: { client: 'web', ...info },
  });
  expect(reply.status).toBe(200);
  visits.set(reply.cookie!, reply.body.visit);
  return { install: reply.cookie!, id: reply.body.deviceId as string };
}
async function android() {
  const reply = await t.request('POST', '/device/registration', {
    body: { client: 'android', ...info },
    origin: null,
  });
  expect(reply.status).toBe(200);
  const { token, deviceId, visit } = reply.body;
  return { token: token as string, id: deviceId as string, visit: visit as string };
}
const asGuest = { 'x-fluengo-expected-user': 'guest' };
/** A visita que cada navegador recebeu no último registro. */
const visits = new Map<string, string>();
const writingAsGuest = (install: string) => ({
  ...asGuest,
  'x-fluengo-visit': visits.get(install)!,
});

const done = (lessonId: string, eventId: string = randomUUID()) => ({
  eventId,
  lessonId,
  lessonVersion: catalog.lesson(lessonId)!.body.version,
  occurredAt: new Date().toISOString(),
});
const guestLesson = (install: string, body = done(first)) =>
  t.request('POST', '/progress/lessons', {
    body,
    cookie: install,
    headers: writingAsGuest(install),
  });
const guestSummary = async (install: string) => {
  const reply = await t.request('GET', '/progress/summary', { cookie: install, headers: asGuest });
  expect(reply.status).toBe(200);
  return progressSummaryResponseSchema.parse(reply.body);
};
const accountSummary = async (session: string) =>
  progressSummaryResponseSchema.parse(
    (await t.request('GET', '/progress/summary', { cookie: session })).body,
  );

/** Entra mandando o aparelho junto; devolve o cookie da sessão. */
async function login(email: string, install: string) {
  const reply = await t.request('POST', '/session', {
    body: { email, password: 'senha-segura-1', client: 'web' },
    cookie: install,
  });
  expect(reply.status).toBe(200);
  return reply.cookie!;
}
async function account(email: string) {
  const reply = await t.register(email);
  return reply.cookie!;
}
const rows = async (table: string) => (await t.db.dump())[table]!;

it('registra com id e token aleatórios e guarda só o hash, sem IP', async () => {
  const web = await t.request('POST', '/device/registration', {
    body: { client: 'web', ...info },
  });
  expect(deviceRegistrationResponseSchema.parse(web.body)).toEqual({
    deviceId: web.body.deviceId,
    visit: web.body.visit,
  });
  const set = web.headers.getSetCookie()[0]!;
  expect(set).toMatch(/^fluengo_install=dev_[\w-]{43};/);
  expect(set).toMatch(/HttpOnly/);
  expect(web.headers.get('cache-control')).toBe('no-store');
  const phone = await android();
  expect(phone.token).toMatch(/^dev_[\w-]{43}$/);

  const stored = await rows('devices');
  expect(stored).toHaveLength(2);
  const text = JSON.stringify(stored);
  expect(text).not.toContain(phone.token);
  expect(text).toContain(sha256(phone.token));
  expect(text).not.toContain('127.0.0.1');
});

it('abrir de novo devolve o mesmo aparelho; dois registros juntos são dois', async () => {
  const web = await browser();
  const again = await t.request('POST', '/device/registration', {
    body: { client: 'web', ...info },
    cookie: web.install,
  });
  expect(again.body.deviceId).toBe(web.id);
  const [a, b] = await Promise.all([android(), android()]);
  expect(a.id).not.toBe(b.id);
  expect(a.token).not.toBe(b.token);
  expect(await rows('devices')).toHaveLength(3);
  expect(await rows('users')).toHaveLength(3);
});

it('registro na web exige Origin, e o cookie do aparelho também', async () => {
  const body = { client: 'web', ...info };
  expect(code(await t.request('POST', '/device/registration', { body, origin: null }))).toEqual([
    403,
    'ORIGIN_NOT_ALLOWED',
  ]);
  const web = await browser();
  // `Basic` o navegador manda sozinho: não dispensa o `Origin`.
  for (const headers of [{}, { authorization: 'Basic YTpi' }]) {
    const reply = await t.request('DELETE', '/device', {
      cookie: web.install,
      origin: null,
      headers,
    });
    expect(code(reply)).toEqual([403, 'ORIGIN_NOT_ALLOWED']);
  }
});

it('limita o registro em massa por IP', async () => {
  for (let i = 0; i < 200; i++) await android();
  const reply = await t.request('POST', '/device/registration', {
    body: { client: 'android', ...info },
  });
  expect(code(reply)).toEqual([429, 'RATE_LIMITED']);
});

it('a rotação troca o token e o antigo deixa de valer, mesmo em dois pedidos juntos', async () => {
  const phone = await android();
  const replies = await Promise.all(
    [0, 1].map(() => t.request('POST', '/device/token', { token: phone.token, origin: null })),
  );
  expect(replies.map((r) => r.status).sort()).toEqual([200, 401]);
  const fresh = replies.find((r) => r.status === 200)!.body.token as string;
  expect(fresh).not.toBe(phone.token);
  const summary = (token: string) =>
    t.request('GET', '/progress/summary', { token, headers: asGuest });
  expect((await summary(phone.token)).status).toBe(401);
  expect((await summary(fresh)).status).toBe(200);
  expect((await t.request('DELETE', '/device', { token: fresh, origin: null })).status).toBe(204);
  expect((await summary(fresh)).status).toBe(401);
  expect(await rows('devices')).toHaveLength(0);
  expect(await rows('users')).toHaveLength(0);
});

it('o visitante tem progresso no servidor com as mesmas regras, só se disser que é visitante', async () => {
  const web = await browser();
  const reply = await guestLesson(web.install);
  expect([reply.status, reply.body.xpAwarded]).toEqual([200, 20]);
  expect((await guestSummary(web.install)).xp).toBe(20);
  // Sem o cabeçalho, continua como hoje: não há sessão.
  const silent = await t.request('POST', '/progress/lessons', {
    body: done(second),
    cookie: web.install,
  });
  expect(code(silent)).toEqual([401, 'UNAUTHENTICATED']);
  const noDevice = await t.request('GET', '/progress/summary', { headers: asGuest });
  expect(code(noDevice)).toEqual([401, 'UNAUTHENTICATED']);
  // Visitante não tem acesso a rotas de conta.
  const exported = await t.request('GET', '/account/export', { cookie: web.install });
  expect(exported.status).toBe(401);
});

it('ao criar a conta o progresso do visitante passa uma única vez', async () => {
  const web = await browser();
  const lesson = done(first);
  await guestLesson(web.install, lesson);
  await t.request('PUT', '/flui/name', {
    body: { eventId: randomUUID(), occurredAt: new Date().toISOString(), name: 'Pipoca' },
    cookie: web.install,
    headers: writingAsGuest(web.install),
  });
  const asked = await t.request('POST', '/account/registration', {
    body: { email: 'ana@example.com' },
  });
  const confirmed = await t.request('POST', '/account/registration/confirm', {
    body: {
      requestId: asked.body.requestId,
      email: 'ana@example.com',
      code: await t.codeFor('ana@example.com'),
      password: 'senha-segura-1',
      client: 'web',
    },
    cookie: web.install,
  });
  const session = confirmed.cookie!;
  const summary = await accountSummary(session);
  expect(summary.xp).toBe(20);
  expect(summary.courses.find((c) => c.course === 'en')!.completedLessonIds).toEqual([first]);
  const flui = await t.request('GET', '/flui', { cookie: session });
  expect(flui.body.name).toBe('Pipoca');

  // Entrada repetida, e duas ao mesmo tempo, não somam de novo.
  await Promise.all([login('ana@example.com', web.install), login('ana@example.com', web.install)]);
  expect((await accountSummary(session)).xp).toBe(20);
  // Reenvio do mesmo evento na conta é duplicado.
  const resent = await t.request('POST', '/progress/sync', {
    body: { events: [{ kind: 'lessonCompleted', ...lesson }] },
    cookie: session,
    headers: { 'x-fluengo-expected-user': confirmed.body.user.id },
  });
  expect(syncResponseSchema.parse(resent.body).results[0]!.status).toBe('duplicate');
});

it('duas contas no mesmo aparelho não se misturam, e sair não devolve nada', async () => {
  await account('ana@example.com');
  await account('bia@example.com');
  const web = await browser();
  const lesson = done(first);
  await guestLesson(web.install, lesson);
  const ana = await login('ana@example.com', web.install);
  await t.request('DELETE', '/session', { cookie: `${ana}; ${web.install}` });
  expect((await guestSummary(web.install)).xp).toBe(0);
  // O reenvio do evento antigo como visitante não volta a valer.
  expect(code(await guestLesson(web.install, lesson))).toEqual([409, 'ACCOUNT_CHANGED']);
  // Nem com a visita nova: o identificador do evento já passou.
  const reopened = await t.request('POST', '/device/registration', {
    body: { client: 'web', ...info },
    cookie: web.install,
  });
  visits.set(web.install, reopened.body.visit);
  expect((await guestLesson(web.install, lesson)).status).toBe(200);
  expect((await guestSummary(web.install)).xp).toBe(0);

  const bia = await login('bia@example.com', web.install);
  expect((await accountSummary(bia)).xp).toBe(0);
  const again = await login('ana@example.com', web.install);
  expect((await accountSummary(again)).xp).toBe(20);
});

it('a lição que a conta já tinha não vale de novo como primeira vez', async () => {
  const ana = await account('ana@example.com');
  await t.request('POST', '/progress/lessons', { body: done(first), cookie: ana });
  const web = await browser();
  await guestLesson(web.install);
  const session = await login('ana@example.com', web.install);
  // 20 da primeira vez e o XP de repetição, nunca 40.
  const { xp } = await accountSummary(session);
  expect(xp).toBeGreaterThanOrEqual(20);
  expect(xp).toBeLessThan(40);
});

it('entrada simultânea de duas contas leva o progresso a uma só', async () => {
  await account('ana@example.com');
  await account('bia@example.com');
  const web = await browser();
  await guestLesson(web.install);
  const sessions = await Promise.all([
    login('ana@example.com', web.install),
    login('bia@example.com', web.install),
  ]);
  const totals = await Promise.all(sessions.map(async (s) => (await accountSummary(s)).xp));
  expect(totals.sort((a, b) => a - b)).toEqual([0, 20]);
});

it('recusa o lote que espera outra conta, com o aparelho junto', async () => {
  const web = await browser();
  const ana = await account('ana@example.com');
  const body = { events: [{ kind: 'lessonCompleted', ...done(first) }] };
  // Há sessão, o lote é de visitante: conta trocada.
  const asVisitor = await t.request('POST', '/progress/sync', {
    body,
    cookie: `${ana}; ${web.install}`,
    headers: asGuest,
  });
  expect(code(asVisitor)).toEqual([409, 'ACCOUNT_CHANGED']);
  // Sem sessão, o lote é de uma conta: não cai no visitante.
  const asAccount = await t.request('POST', '/progress/sync', {
    body,
    cookie: web.install,
    headers: { 'x-fluengo-expected-user': randomUUID() },
  });
  expect(code(asAccount)).toEqual([401, 'UNAUTHENTICATED']);
  expect(await rows('events')).toHaveLength(0);
});

it('no Android o token vai como Bearer e, com conta, no cabeçalho próprio', async () => {
  const phone = await android();
  const guest = await t.request('POST', '/progress/lessons', {
    body: done(first),
    token: phone.token,
    origin: null,
    headers: { ...asGuest, 'x-fluengo-visit': phone.visit },
  });
  expect(guest.status).toBe(200);
  await account('ana@example.com');
  const entered = await t.request('POST', '/session', {
    body: { email: 'ana@example.com', password: 'senha-segura-1', client: 'android' },
    origin: null,
    headers: { 'x-fluengo-installation': phone.token },
  });
  const summary = await t.request('GET', '/progress/summary', { token: entered.body.token });
  expect(summary.body.xp).toBe(20);
  const listed = await t.request('GET', '/account/devices', {
    token: entered.body.token,
    headers: { 'x-fluengo-installation': phone.token },
  });
  expect(accountDevicesResponseSchema.parse(listed.body).devices).toMatchObject([
    { id: phone.id, current: true },
  ]);
});

it('lista os aparelhos da conta e desconecta um, sem alcançar os de outra', async () => {
  const ana = await account('ana@example.com');
  const bia = await account('bia@example.com');
  const one = await browser();
  const two = await browser();
  const first_ = await login('ana@example.com', one.install);
  const other = await login('ana@example.com', two.install);
  const list = async (session: string) =>
    accountDevicesResponseSchema.parse(
      (await t.request('GET', '/account/devices', { cookie: session })).body,
    ).devices;
  expect((await list(ana)).map((d) => d.id).sort()).toEqual([one.id, two.id].sort());

  const foreign = await t.request('DELETE', `/account/devices/${one.id}`, { cookie: bia });
  expect(code(foreign)).toEqual([404, 'NOT_FOUND']);
  expect(code(await t.request('DELETE', '/account/devices/nao-e-uuid', { cookie: ana }))).toEqual([
    404,
    'NOT_FOUND',
  ]);
  const reply = await t.request('DELETE', `/account/devices/${two.id}`, { cookie: ana });
  expect(reply.status).toBe(204);
  expect((await list(first_)).map((d) => d.id)).toEqual([one.id]);
  expect((await t.request('GET', '/progress/summary', { cookie: other })).status).toBe(401);
  expect(
    (await t.request('GET', '/progress/summary', { cookie: two.install, headers: asGuest })).status,
  ).toBe(401);

  // Sair desliga o aparelho.
  await t.request('DELETE', '/session', { cookie: first_ });
  expect(await list(ana)).toEqual([]);
});

it('liga o aparelho registrado por quem já estava na conta', async () => {
  const ana = await account('ana@example.com');
  const reply = await t.request('POST', '/device/registration', {
    body: { client: 'web', ...info },
    cookie: ana,
  });
  const listed = await t.request('GET', '/account/devices', { cookie: ana });
  expect(listed.body.devices.map((d: { id: string }) => d.id)).toEqual([reply.body.deviceId]);
});

it('grava a atividade no máximo uma vez por dia', async () => {
  const web = await browser();
  const seen = async () => (await rows('devices'))[0]!;
  const before = await seen();
  t.advance(60);
  const open = (appVersion: string) =>
    t.request('POST', '/device/registration', {
      body: { client: 'web', appVersion, locale: 'es-CO' },
      cookie: web.install,
    });
  await open('1.0.1');
  expect(await seen()).toEqual(before);
  t.advance(DAY);
  await open('1.0.2');
  const after = await seen();
  expect(after.last_seen_at).not.toEqual(before.last_seen_at);
  expect(after.created_at).toEqual(before.created_at);
  expect([after.app_version, after.locale]).toEqual(['1.0.2', 'es-CO']);
});

it('consentimentos começam desligados, são separados e podem ser retirados', async () => {
  const web = await browser();
  const get = async () => (await t.request('GET', '/device/consent', { cookie: web.install })).body;
  expect(await get()).toEqual({
    statistics: { granted: false, textVersion: null, decidedAt: null },
    ads: { granted: false, textVersion: null, decidedAt: null },
  });
  const put = (body: unknown) => t.request('PUT', '/device/consent', { body, cookie: web.install });
  const accepted = await put({ statistics: { granted: true, textVersion: '2026-12' } });
  expect(accepted.status).toBe(200);
  expect(accepted.body.statistics).toMatchObject({ granted: true, textVersion: '2026-12' });
  expect(accepted.body.statistics.decidedAt).toEqual(expect.any(String));
  expect(accepted.body.ads.granted).toBe(false);
  await put({ statistics: { granted: false, textVersion: '2026-12' } });
  expect((await get()).statistics.granted).toBe(false);
  expect(await rows('device_days')).toHaveLength(0);
  expect((await put({})).status).toBe(400);
});

it('a estatística conta só quem aceitou, por dia, com retorno em 1 e 7 dias', async () => {
  const yes = await browser();
  await browser();
  const today = async () => (await deviceStats(t.db.orm, new Date())).at(-1);
  await guestLesson(yes.install);
  expect(await today()).toBeUndefined();
  await t.request('PUT', '/device/consent', {
    body: { statistics: { granted: true, textVersion: '1' } },
    cookie: yes.install,
  });
  await guestLesson(yes.install, done(second));
  const stats = await deviceStats(t.db.orm, new Date());
  expect(stats).toHaveLength(1);
  expect(stats[0]).toMatchObject({
    active: 1,
    new: 1,
    platforms: { web: 1 },
    locales: { 'pt-BR': 1 },
    courses: { en: 1 },
    lessons: { en: 1 },
    returnedAfter1: null,
    returnedAfter7: null,
  });

  t.advance(DAY);
  await guestSummary(yes.install);
  const later = new Date(Date.now() + 8 * DAY * 1000);
  const [day0, day1] = await deviceStats(t.db.orm, later);
  expect(day0).toMatchObject({ returnedAfter1: 1, returnedAfter7: 0 });
  expect(day1).toMatchObject({ active: 1, new: 0 });
});

it('exporta e exclui o visitante', async () => {
  const web = await browser();
  await guestLesson(web.install);
  const reply = await t.request('GET', '/device/export', { cookie: web.install });
  const exported = deviceExportResponseSchema.parse(reply.body);
  expect(exported.device.id).toBe(web.id);
  expect(exported.events).toHaveLength(1);
  expect((await t.request('DELETE', '/device', { cookie: web.install })).status).toBe(204);
  for (const table of ['devices', 'users', 'events', 'review_cards'])
    expect(await rows(table)).toHaveLength(0);
});

it('a exportação da conta traz os aparelhos, e excluir a conta os apaga', async () => {
  await account('ana@example.com');
  const web = await browser();
  await guestLesson(web.install);
  const session = await login('ana@example.com', web.install);
  const reply = await t.request('GET', '/account/export', { cookie: session });
  const exported = accountExportResponseSchema.parse(reply.body);
  expect(exported.devices).toMatchObject([{ id: web.id, platform: 'web' }]);
  const gone = await t.request('DELETE', '/account', {
    body: { password: 'senha-segura-1' },
    cookie: session,
  });
  expect(gone.status).toBe(204);
  for (const table of ['devices', 'users', 'events']) expect(await rows(table)).toHaveLength(0);
});

it('a limpeza apaga o visitante parado há muito tempo, e só ele', async () => {
  await account('ana@example.com');
  const old = await browser();
  await guestLesson(old.install);
  t.advance(179 * DAY);
  const recent = await browser();
  t.advance(2 * DAY);
  await t.purge();
  expect((await rows('devices')).map((d) => d.id)).toEqual([recent.id]);
  expect(await rows('users')).toHaveLength(2);
  expect(await rows('events')).toHaveLength(0);
});

it('um token que veio em cookie nunca sai no corpo: pedido android com cookie é recusado', async () => {
  await account('ana@example.com');
  const web = await browser();
  const credentials = { email: 'ana@example.com', password: 'senha-segura-1' };
  const entered = await t.request('POST', '/session', {
    body: { ...credentials, client: 'web' },
    cookie: web.install,
  });
  // Todos os cookies que um navegador teria: sessão, aparelho conhecido e aparelho registrado.
  const jar = [...entered.headers.getSetCookie().map((value) => value.split(';')[0]!), web.install];
  const secrets = jar.map((value) => value.split('=')[1]!);
  const asked = await t.request('POST', '/account/registration', {
    body: { email: 'bia@example.com' },
  });
  const confirmation = {
    requestId: asked.body.requestId,
    email: 'bia@example.com',
    code: await t.codeFor('bia@example.com'),
    password: 'senha-segura-1',
  };
  for (const cookie of [...jar, jar.join('; ')]) {
    for (const [path, body] of [
      ['/device/registration', { ...info, client: 'android' }],
      ['/session', { ...credentials, client: 'android' }],
      ['/account/registration/confirm', { ...confirmation, client: 'android' }],
    ] as const) {
      const reply = await t.request('POST', path, { body, cookie });
      expect(code(reply)).toEqual([400, 'VALIDATION_FAILED']);
      for (const secret of secrets) expect(reply.text).not.toContain(secret);
    }
  }
  // Na rotação, quem veio por cookie recebe cookie.
  const rotated = await t.request('POST', '/device/token', { cookie: web.install });
  expect([rotated.status, rotated.body]).toEqual([200, {}]);
  // A recusa não gastou o código.
  const confirmed = await t.request('POST', '/account/registration/confirm', {
    body: { ...confirmation, client: 'web' },
  });
  expect(confirmed.status).toBe(200);
});

it('ligar pela sessão também passa o progresso, que não vai para outra conta', async () => {
  const ana = await account('ana@example.com');
  await account('bia@example.com');
  const web = await browser();
  await guestLesson(web.install);
  // Um cliente que entrou sem mandar o aparelho e só depois o apresenta.
  await t.request('GET', '/session', { cookie: `${ana}; ${web.install}` });
  expect((await accountSummary(ana)).xp).toBe(20);
  const bia = await login('bia@example.com', web.install);
  expect((await accountSummary(bia)).xp).toBe(0);
});

const consentOn = (install: string) =>
  t.request('PUT', '/device/consent', {
    body: { statistics: { granted: true, textVersion: '1' } },
    cookie: install,
  });

it('retirar o consentimento com um pedido em curso não recria linhas', async () => {
  const web = await browser();
  await consentOn(web.install);
  const devices = createDevices(t.db.orm, () => new Date());
  const [stale] = await t.db.orm.select().from(deviceTable);
  await t.request('PUT', '/device/consent', {
    body: { statistics: { granted: false, textVersion: '1' } },
    cookie: web.install,
  });
  await devices.count(stale, [{ course: 'en', lesson: true }]);
  expect(await rows('device_days')).toHaveLength(0);
  expect(await rows('daily_lessons')).toHaveLength(0);
});

it('falha na estatística opcional não derruba a resposta do progresso', async () => {
  const web = await browser();
  await consentOn(web.install);
  await t.db.orm.execute(sql`alter table daily_lessons rename to daily_lessons_fora`);
  try {
    const reply = await guestLesson(web.install);
    expect([reply.status, reply.body.xpAwarded]).toEqual([200, 20]);
  } finally {
    await t.db.orm.execute(sql`alter table daily_lessons_fora rename to daily_lessons`);
  }
});

it('as exportações trazem o consentimento e a atividade guardada', async () => {
  await account('ana@example.com');
  const web = await browser();
  await consentOn(web.install);
  await guestLesson(web.install);
  const guest = deviceExportResponseSchema.parse(
    (await t.request('GET', '/device/export', { cookie: web.install })).body,
  );
  expect(guest.device.consent.statistics.granted).toBe(true);
  expect(guest.device.activity.map((a) => a.course)).toEqual([undefined, 'en']);
  const session = await login('ana@example.com', web.install);
  const exported = accountExportResponseSchema.parse(
    (await t.request('GET', '/account/export', { cookie: session })).body,
  );
  expect(exported.devices![0]!.consent.statistics.granted).toBe(true);
  expect(exported.devices![0]!.activity).toHaveLength(2);
});
