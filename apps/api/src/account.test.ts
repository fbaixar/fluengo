import {
  accountExportResponseSchema,
  codeRequestedResponseSchema,
  apiErrorSchema,
  currentSessionResponseSchema,
  sessionResponseFor,
} from '@fluengo/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { origin, startTestApp, type Reply, type TestApp } from './testing.ts';

// Vários testes fazem muitos scrypt de verdade; nos runners do CI passam dos 5 s padrão.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.reset();
});

const ana = 'ana@example.com';
const bia = 'bia@example.com';
const password = 'senha-segura-1';
const newPassword = 'outra-senha-22';

function expectError(reply: Reply, status: number, code: string) {
  expect({ status: reply.status, code: apiErrorSchema.parse(reply.body).error.code }).toEqual({
    status,
    code,
  });
}
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
const session = async (init: { cookie?: string | undefined; token?: string }) =>
  currentSessionResponseSchema.parse((await t.request('GET', '/session', init)).body).user;
const login = (email: string, secret = password, client = 'web') =>
  t.request('POST', '/session', { body: { email, password: secret, client } });
const requestCode = (kind: 'registration' | 'password-reset', email: string) =>
  t.request('POST', `/account/${kind}`, { body: { email } });
const confirm = (
  kind: 'registration' | 'password-reset',
  email: string,
  { requestId, code }: { requestId: string; code: string },
  secret = password,
  client = 'web',
) =>
  t.request('POST', `/account/${kind}/confirm`, {
    body: { requestId, email, code, password: secret, client },
  });
/** Pede um código e devolve o par que o confirma. */
async function ask(kind: 'registration' | 'password-reset', email: string) {
  const reply = await requestCode(kind, email);
  return { requestId: reply.body.requestId as string, code: await t.codeFor(email) };
}

/** O que o cliente enxerga, sem o que muda a cada resposta. */
const visible = (reply: Reply) => ({
  status: reply.status,
  text: reply.text.replace(/"requestId":"[\w-]{43}"/, '"requestId":"…"'),
  headers: [...reply.headers.keys()].filter((name) => name !== 'date').sort(),
});

describe('cadastro', () => {
  it('pede o código, confirma e entra na web só com cookie HttpOnly', async () => {
    const asked = await requestCode('registration', ana);
    expect(asked.status).toBe(202);
    const { requestId } = codeRequestedResponseSchema.parse(asked.body);
    expect(asked.headers.getSetCookie()).toEqual([]);
    expect((await t.mailTo(ana))?.text).toContain('mais de um código');

    const done = await confirm('registration', ana, { requestId, code: await t.codeFor(ana) });
    expect(done.status).toBe(200);
    expect(sessionResponseFor.web.parse(done.body).user).toMatchObject({
      email: ana,
      role: 'user',
    });
    const [setCookie] = done.headers.getSetCookie();
    expect(setCookie).toMatch(/^fluengo_session=[\w-]{43};/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(setCookie).not.toContain('Secure');
    expect(done.headers.get('cache-control')).toBe('no-store');
    expect(await session({ cookie: done.cookie })).toMatchObject({ email: ana });
  });

  it('no Android devolve o token no corpo e não manda cookie', async () => {
    const done = await t.register(ana, password, 'android');
    const { token } = sessionResponseFor.android.parse(done.body);
    expect(done.headers.getSetCookie()).toEqual([]);
    expect(await session({ token })).toMatchObject({ email: ana });
  });

  it('trata o e-mail sem diferenciar maiúsculas', async () => {
    await t.register(ana);
    expect((await login('ANA@Example.com')).status).toBe(200);
  });

  it('responde igual para conta existente e inexistente e avisa o dono por e-mail', async () => {
    await t.register(ana);
    const existing = await requestCode('registration', ana);
    const unknown = await requestCode('registration', bia);
    expect(visible(existing)).toEqual(visible(unknown));
    expect(existing.headers.getSetCookie()).toEqual([]);
    expect(existing.text).not.toContain('token');

    const notice = await t.mailTo(ana);
    expect(notice?.text).toContain('já tem uma conta');
    expect(notice?.text).not.toMatch(/\b\d{6}\b/);

    const code = await t.codeFor(bia);
    const refusedExisting = await confirm('registration', ana, {
      requestId: existing.body.requestId,
      code,
    });
    const refusedUnknown = await confirm('registration', 'cris@example.com', {
      requestId: unknown.body.requestId,
      code,
    });
    expectError(refusedExisting, 400, 'INVALID_CODE');
    expect(visible(refusedExisting)).toEqual(visible(refusedUnknown));
    expect(refusedExisting.headers.getSetCookie()).toEqual([]);
  });

  it('não diferencia os caminhos pelo limite de tentativas', async () => {
    await t.register(ana);
    await t.db.clearRateLimits();
    const statuses = async (email: string) => {
      const all = [];
      for (let i = 0; i < 5; i++) all.push((await requestCode('registration', email)).status);
      return all;
    };
    expect(await statuses(ana)).toEqual(await statuses(bia));
  });
});

describe.each(['registration', 'password-reset'] as const)('código de %s', (kind) => {
  const prepare = async () => {
    if (kind === 'password-reset') await t.register(ana);
    return ask(kind, ana);
  };

  it('recusa código errado e esgota depois de 5 tentativas', async () => {
    const sent = await prepare();
    const miss = { ...sent, code: wrong(sent.code) };
    for (let i = 0; i < 5; i++) {
      expectError(await confirm(kind, ana, miss, newPassword), 400, 'INVALID_CODE');
    }
    expectError(await confirm(kind, ana, sent, newPassword), 400, 'INVALID_CODE');
  });

  it('recusa código vencido', async () => {
    const sent = await prepare();
    t.advance(901);
    expectError(await confirm(kind, ana, sent, newPassword), 400, 'INVALID_CODE');
  });

  it('só vale uma vez', async () => {
    const sent = await prepare();
    expect((await confirm(kind, ana, sent, newPassword)).status).toBe(200);
    expectError(await confirm(kind, ana, sent, newPassword), 400, 'INVALID_CODE');
  });

  it('em paralelo, só uma confirmação vence', async () => {
    const sent = await prepare();
    const replies = await Promise.all(
      Array.from({ length: 8 }, () => confirm(kind, ana, sent, newPassword)),
    );
    expect(replies.filter((r) => r.status === 200)).toHaveLength(1);
    for (const reply of replies.filter((r) => r.status !== 200)) {
      expectError(reply, 400, 'INVALID_CODE');
    }
  });

  it('um pedido novo não invalida o de outra pessoa nem gasta suas tentativas', async () => {
    const mine = await prepare();
    const theirs = await ask(kind, ana);
    expect(theirs.requestId).not.toBe(mine.requestId);
    for (let i = 0; i < 5; i++) {
      const miss = { ...theirs, code: wrong(theirs.code) };
      expectError(await confirm(kind, ana, miss, newPassword), 400, 'INVALID_CODE');
    }
    expect((await confirm(kind, ana, mine, newPassword)).status).toBe(200);
  });

  it('dois pedidos confirmados em paralelo: um vence, o outro é recusado', async () => {
    const first = await prepare();
    const second = await ask(kind, ana);
    const replies = await Promise.all(
      [first, second].map((sent) => confirm(kind, ana, sent, newPassword)),
    );
    expect(replies.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it('o código não vale sem o pedido certo, e a confirmação encerra os outros pedidos', async () => {
    const first = await prepare();
    const second = await ask(kind, ana);
    const crossed = { requestId: first.requestId, code: wrong(first.code) };
    expectError(await confirm(kind, ana, crossed, newPassword), 400, 'INVALID_CODE');
    const forged = { requestId: 'x'.repeat(43), code: second.code };
    expectError(await confirm(kind, ana, forged, newPassword), 400, 'INVALID_CODE');
    const missing = await t.request('POST', `/account/${kind}/confirm`, {
      body: { email: ana, code: second.code, password: newPassword, client: 'web' },
    });
    expectError(missing, 400, 'VALIDATION_FAILED');
    expect((await confirm(kind, ana, second, newPassword)).status).toBe(200);
    expectError(await confirm(kind, ana, first, newPassword), 400, 'INVALID_CODE');
  });
});

describe('entrar e sair', () => {
  it('não revela se a conta existe', async () => {
    await t.register(ana);
    const wrongPassword = await login(ana, 'errada-errada');
    const unknown = await login(bia, 'errada-errada');
    expectError(wrongPassword, 401, 'INVALID_CREDENTIALS');
    expect(visible(wrongPassword)).toEqual(visible(unknown));
  });

  it('gasta tempo parecido com conta existente e inexistente', async () => {
    await t.register(ana);
    const time = async (email: string) => {
      const samples = [];
      for (let i = 0; i < 3; i++) {
        const start = performance.now();
        await login(email, 'errada-errada');
        samples.push(performance.now() - start);
      }
      return samples.sort((a, b) => a - b)[1]!;
    };
    const known = await time(ana);
    const unknown = await time(bia);
    expect(unknown).toBeGreaterThan(known / 3);
    expect(unknown).toBeLessThan(known * 3);
  });

  it('sair revoga a sessão e apaga o cookie', async () => {
    const { cookie } = await t.register(ana);
    const out = await t.request('DELETE', '/session', { cookie });
    expect(out.status).toBe(204);
    expect(out.headers.getSetCookie()[0]).toMatch(/^fluengo_session=;/);
    expect(await session({ cookie })).toBeNull();
    expectError(await t.request('GET', '/account/export', { cookie }), 401, 'UNAUTHENTICATED');
  });

  it('sair de todos os aparelhos revoga todas as sessões só daquela pessoa', async () => {
    const web = await t.register(ana);
    const app = await login(ana, password, 'android');
    const other = await t.register(bia);
    expect((await t.request('DELETE', '/sessions', { cookie: web.cookie })).status).toBe(204);
    expect(await session({ cookie: web.cookie })).toBeNull();
    expect(await session({ token: app.body.token })).toBeNull();
    expect(await session({ cookie: other.cookie })).toMatchObject({ email: bia });
    expectError(await t.request('DELETE', '/sessions'), 401, 'UNAUTHENTICATED');
  });

  it('a sessão vence', async () => {
    const { cookie } = await t.register(ana);
    t.advance(30 * 24 * 3600 + 1);
    expect(await session({ cookie })).toBeNull();
  });

  it('sem sessão, ou com token inventado, não há usuário', async () => {
    expect(await session({})).toBeNull();
    expect(await session({ token: 'x'.repeat(43) })).toBeNull();
  });
});

describe('senha', () => {
  const change = (cookie: string | undefined, currentPassword: string) =>
    t.request('PUT', '/account/password', { cookie, body: { currentPassword, newPassword } });

  it('trocar exige a senha atual e revoga as outras sessões', async () => {
    const web = await t.register(ana);
    const app = await login(ana, password, 'android');
    expectError(await change(web.cookie, 'errada-errada'), 401, 'INVALID_CREDENTIALS');
    expect(await session({ token: app.body.token })).not.toBeNull();

    expect((await change(web.cookie, password)).status).toBe(204);
    expect(await session({ cookie: web.cookie })).not.toBeNull();
    expect(await session({ token: app.body.token })).toBeNull();
    expectError(await login(ana), 401, 'INVALID_CREDENTIALS');
    expect((await login(ana, newPassword)).status).toBe(200);
  });

  it('recuperar revoga as sessões antigas e emite uma nova', async () => {
    const old = await t.register(ana);
    const sent = await ask('password-reset', ana);
    expect((await t.mailTo(ana))?.text).toContain('mais de um código');
    const done = await confirm('password-reset', ana, sent, newPassword);
    expect(done.status).toBe(200);
    expect(await session({ cookie: old.cookie })).toBeNull();
    expect(await session({ cookie: done.cookie })).not.toBeNull();
    expectError(await login(ana), 401, 'INVALID_CREDENTIALS');
    expect((await login(ana, newPassword)).status).toBe(200);
  });

  it('o pedido de recuperação responde igual e não escreve a quem não tem conta', async () => {
    await t.register(ana);
    const existing = await requestCode('password-reset', ana);
    const unknown = await requestCode('password-reset', bia);
    expect(existing.status).toBe(202);
    expect(visible(existing)).toEqual(visible(unknown));
    expect(existing.headers.getSetCookie()).toEqual([]);
    expect(await t.mailTo(bia)).toBeUndefined();

    const code = wrong(await t.codeFor(ana));
    const badExisting = await confirm(
      'password-reset',
      ana,
      { requestId: existing.body.requestId, code },
      newPassword,
    );
    const badUnknown = await confirm(
      'password-reset',
      bia,
      { requestId: unknown.body.requestId, code },
      newPassword,
    );
    expect(visible(badExisting)).toEqual(visible(badUnknown));
  });
});

describe('dados da pessoa', () => {
  it('exporta só os próprios dados', async () => {
    const mine = await t.register(ana);
    await t.register(bia);
    const reply = await t.request('GET', '/account/export', { cookie: mine.cookie });
    const data = accountExportResponseSchema.parse(reply.body);
    expect(data.user.email).toBe(ana);
    expect(reply.text).not.toContain(bia);
    expect(reply.text).not.toContain('scrypt');
  });

  it('guarda com data o que foi marcado no cadastro e deixa sair das novidades', async () => {
    const asked = await t.request('POST', '/account/registration', { body: { email: ana } });
    const confirm = async (acceptance: unknown) =>
      t.request('POST', '/account/registration/confirm', {
        body: {
          requestId: asked.body.requestId,
          email: ana,
          code: await t.codeFor(ana),
          password,
          client: 'web',
          acceptance,
        },
      });
    const marketing = { granted: true, textVersion: '2026-12-30' };
    expectError(await confirm({ adult: false, marketing }), 400, 'VALIDATION_FAILED');
    expectError(await confirm({ marketing }), 400, 'VALIDATION_FAILED');
    const { cookie } = await confirm({ adult: true, terms: '2027-01-15', marketing });

    const exported = async () =>
      accountExportResponseSchema.parse(
        (await t.request('GET', '/account/export', { cookie })).body,
      ).acceptance;
    const first = await exported();
    expect(first?.adultAt).toBeTruthy();
    expect(first?.terms?.version).toBe('2027-01-15');
    expect(first?.marketing).toMatchObject(marketing);

    const off = await t.request('PUT', '/account/marketing', {
      cookie,
      body: { granted: false, textVersion: '2026-12-30' },
    });
    expect(off.body.granted).toBe(false);
    expect((await t.request('GET', '/account/marketing', { cookie })).body).toEqual(off.body);
    // Sair das novidades não apaga a declaração nem o aceite.
    expect(await exported()).toEqual({ ...first, marketing: off.body });
  });

  it('novidades começam desligadas, valem por conta e exigem a sessão certa', async () => {
    const mine = await t.register(ana);
    const other = await t.register(bia);
    const get = async (cookie = mine.cookie) =>
      (await t.request('GET', '/account/marketing', { cookie })).body;
    const none = { granted: false, textVersion: null, decidedAt: null };
    expect(await get()).toEqual(none);
    const body = { granted: true, textVersion: '2026-12-30' };
    expectError(await t.request('PUT', '/account/marketing', { body }), 401, 'UNAUTHENTICATED');
    expectError(
      await t.request('PUT', '/account/marketing', {
        cookie: mine.cookie,
        body,
        headers: { 'x-fluengo-expected-user': other.body.user.id },
      }),
      409,
      'ACCOUNT_CHANGED',
    );
    expectError(
      await t.request('GET', '/account/marketing', {
        cookie: mine.cookie,
        headers: { 'x-fluengo-expected-user': other.body.user.id },
      }),
      409,
      'ACCOUNT_CHANGED',
    );
    expect(await get()).toEqual(none);
    await t.request('PUT', '/account/marketing', { cookie: mine.cookie, body });
    expect((await get()).granted).toBe(true);
    expect(await get(other.cookie)).toEqual(none);
  });

  it('não lê nem altera outra pessoa sem a sessão e a senha dela', async () => {
    const mine = await t.register(ana);
    await t.register(bia, 'senha-da-bia-9');
    const remove = await t.request('DELETE', '/account', {
      cookie: mine.cookie,
      body: { password: 'senha-da-bia-9' },
    });
    expectError(remove, 401, 'INVALID_CREDENTIALS');
    const smuggled = await t.request('DELETE', '/account', {
      cookie: mine.cookie,
      body: { password, email: bia },
    });
    expectError(smuggled, 400, 'VALIDATION_FAILED');
    expect((await login(bia, 'senha-da-bia-9')).status).toBe(200);
    expectError(await t.request('GET', '/account/export'), 401, 'UNAUTHENTICATED');
  });

  it('não troca senha, não exporta nem sai de todos se a conta esperada mudou', async () => {
    const mine = await t.register(ana);
    const other = await t.register(bia);
    const stale = {
      cookie: mine.cookie,
      headers: { 'x-fluengo-expected-user': other.body.user.id as string },
    };
    expectError(
      await t.request('PUT', '/account/password', {
        ...stale,
        body: { currentPassword: password, newPassword },
      }),
      409,
      'ACCOUNT_CHANGED',
    );
    expectError(await t.request('GET', '/account/export', stale), 409, 'ACCOUNT_CHANGED');
    expectError(await t.request('DELETE', '/sessions', stale), 409, 'ACCOUNT_CHANGED');
    expect((await login(ana)).status).toBe(200);
    expect((await session({ cookie: mine.cookie }))?.email).toBe(ana);
  });

  it('não exclui se a sessão já é de outra conta, mesmo com a senha igual', async () => {
    const mine = await t.register(ana);
    const other = await t.register(bia);
    const reply = await t.request('DELETE', '/account', {
      cookie: other.cookie,
      headers: { 'x-fluengo-expected-user': mine.body.user.id as string },
      body: { password },
    });
    expectError(reply, 409, 'ACCOUNT_CHANGED');
    expect((await login(bia)).status).toBe(200);
  });

  it('excluir apaga conta, sessões, códigos e contadores', async () => {
    const mine = await t.register(ana);
    const app = await login(ana, password, 'android');
    await requestCode('password-reset', ana);
    const other = await t.register(bia);

    const removed = await t.request('DELETE', '/account', {
      cookie: mine.cookie,
      body: { password },
    });
    expect(removed.status).toBe(204);
    expect(removed.headers.getSetCookie()[0]).toMatch(/^fluengo_session=;/);
    expect(await session({ token: app.body.token })).toBeNull();
    expectError(await login(ana), 401, 'INVALID_CREDENTIALS');
    expect(await session({ cookie: other.cookie })).not.toBeNull();

    await t.db.clearRateLimits();
    await t.request('DELETE', '/session', { cookie: other.cookie });
    const dump = await t.db.dump();
    expect(dump.users).toHaveLength(1);
    expect(dump.sessions).toHaveLength(0);
    expect(dump.verification_codes).toHaveLength(0);
    const ids = dump.known_devices!.map((device) => device.user_id);
    expect(ids).toEqual([dump.users![0]!.id]);
    expect(dump.deleted_users).toMatchObject([{ user_id: mine.body.user.id }]);
  });

  it('o banco guarda só hashes', async () => {
    const done = await t.register(ana, password, 'android');
    const { requestId, code } = await ask('password-reset', ana);
    const dump = await t.db.dump();
    const stored = JSON.stringify(dump);
    expect(stored).not.toContain(password);
    expect(stored).not.toContain(done.body.token);
    expect(stored).not.toContain(done.body.deviceToken);
    expect(stored).not.toContain(requestId);
    expect(stored).not.toContain(`"${code}"`);
    expect(dump.users![0]!.password_hash).toMatch(/^scrypt\$32768\$8\$3\$/);
    expect(stored).not.toContain('127.0.0.1');
  });
});

describe('proteções', () => {
  const evil = 'https://evil.example';

  it('recusa mudança de estado com Origin errado', async () => {
    const { cookie } = await t.register(ana);
    for (const [method, path] of [
      ['POST', '/session'],
      ['DELETE', '/session'],
      ['DELETE', '/sessions'],
      ['POST', '/account/registration'],
      ['PUT', '/account/password'],
      ['DELETE', '/account'],
    ] as const) {
      expectError(
        await t.request(method, path, { cookie, origin: evil }),
        403,
        'ORIGIN_NOT_ALLOWED',
      );
    }
    expect(await session({ cookie })).not.toBeNull();
  });

  it('com cookie, ou pedindo cookie, exige Origin', async () => {
    const { cookie } = await t.register(ana);
    expectError(
      await t.request('DELETE', '/session', { cookie, origin: null }),
      403,
      'ORIGIN_NOT_ALLOWED',
    );
    expectError(
      await t.request('POST', '/session', {
        origin: null,
        body: { email: ana, password, client: 'web' },
      }),
      403,
      'ORIGIN_NOT_ALLOWED',
    );
    expect(await session({ cookie })).not.toBeNull();
  });

  it('um Authorization que não é Bearer não dispensa o Origin do cookie', async () => {
    const { cookie } = await t.register(ana);
    const reply = await t.request('DELETE', '/session', {
      cookie,
      origin: null,
      headers: { authorization: 'Basic YW5hOnNlbmhh' },
    });
    expectError(reply, 403, 'ORIGIN_NOT_ALLOWED');
    expect(await session({ cookie })).not.toBeNull();
  });

  it('um Bearer de aparelho não usa o cookie de sessão nem dispensa o Origin', async () => {
    const { cookie } = await t.register(ana);
    const installation = `dev_${'a'.repeat(43)}`;
    const headers = { authorization: `Bearer ${installation}` };
    const reply = await t.request('DELETE', '/session', { cookie, origin: null, headers });
    expectError(reply, 403, 'ORIGIN_NOT_ALLOWED');
    expect(await session({ cookie })).not.toBeNull();
    const read = await t.request('GET', '/session', { cookie, headers });
    expect(read.body).toEqual({ user: null });
    expect(await session({ cookie })).not.toBeNull();
  });

  it('rota inexistente continua sendo 404 em qualquer método', async () => {
    const reply = await t.request('POST', '/nada', { origin: null, body: {} });
    expectError(reply, 404, 'NOT_FOUND');
  });

  it('o Android com Bearer funciona sem Origin', async () => {
    await t.register(ana);
    const app = await t.request('POST', '/session', {
      origin: null,
      body: { email: ana, password, client: 'android' },
    });
    expect(app.status).toBe(200);
    const out = await t.request('DELETE', '/session', { token: app.body.token, origin: null });
    expect(out.status).toBe(204);
    expect(await session({ token: app.body.token })).toBeNull();
  });

  it('limita tentativas de entrada por conta e libera depois da janela', async () => {
    await t.register(ana);
    let last: Reply | undefined;
    for (let i = 0; i < 11; i++) last = await login(ana, 'errada-errada');
    expectError(last!, 429, 'RATE_LIMITED');
    expect(Number(last!.headers.get('retry-after'))).toBeGreaterThan(0);
    expectError(await login(ana), 429, 'RATE_LIMITED');
    t.advance(901);
    expect((await login(ana)).status).toBe(200);
  });

  it('limita por IP, ignorando X-Forwarded-For sem TRUST_PROXY', async () => {
    const replies = await Promise.all(
      Array.from({ length: 101 }, (_, i) =>
        t.request('POST', '/session', {
          headers: { 'x-forwarded-for': `10.0.0.${i}` },
          body: { email: `p${i}@example.com`, password, client: 'web' },
        }),
      ),
    );
    const refused = replies.filter((reply) => reply.status === 429);
    expect(refused).toHaveLength(1);
    expectError(refused[0]!, 429, 'RATE_LIMITED');
  }, 30_000);

  it.each([
    ['/lessons/%zz', 400],
    [`/lessons/${'a'.repeat(200)}`, 414],
  ])('erro do roteador em %s também sai no formato do contrato', async (path, status) => {
    const reply = await t.request('GET', path);
    expectError(reply, status, 'VALIDATION_FAILED');
    expect(reply.text).not.toContain('FST_');
  });

  it('sai mesmo com Content-Type JSON e sem corpo', async () => {
    const { cookie } = await t.register(ana);
    const out = await t.request('DELETE', '/session', {
      cookie,
      headers: { 'content-type': 'application/json' },
    });
    expect(out.status).toBe(204);
    expect(await session({ cookie })).toBeNull();
  });

  it('aceita o esquema bearer em qualquer caixa', async () => {
    const done = await t.register(ana, password, 'android');
    for (const scheme of ['bearer', 'BEARER']) {
      const reply = await t.request('GET', '/session', {
        headers: { authorization: `${scheme} ${done.body.token}` },
      });
      expect(reply.body.user?.email).toBe(ana);
    }
  });

  it('erros saem no formato do contrato, sem detalhes internos', async () => {
    const invalid = await t.request('POST', '/account/registration', { body: { email: 'x' } });
    expectError(invalid, 400, 'VALIDATION_FAILED');
    expect(invalid.body.error.fields).toEqual(['email']);
    expectError(
      await t.request('POST', '/session', { raw: '{"email":', origin }),
      400,
      'VALIDATION_FAILED',
    );
    expectError(await t.request('GET', '/nada'), 404, 'NOT_FOUND');
  });
});

describe('TRUST_PROXY', () => {
  it('com um proxy confiável, o limite vale por IP do cliente', async () => {
    const behind = await startTestApp({ env: { TRUST_PROXY: '127.0.0.1' } });
    try {
      const attempt = (ip: string, i: number) =>
        behind.request('POST', '/session', {
          headers: { 'x-forwarded-for': ip },
          body: { email: `p${i}@example.com`, password, client: 'web' },
        });
      await Promise.all(Array.from({ length: 100 }, (_, i) => attempt('203.0.113.1', i)));
      expect((await attempt('203.0.113.1', 100)).status).toBe(429);
      expect((await attempt('203.0.113.2', 101)).status).toBe(401);
    } finally {
      await behind.close();
    }
  }, 30_000);
});

describe('log', () => {
  it('não registra e-mail, senha, código nem token, mesmo com o banco fora', async () => {
    const lines: string[] = [];
    const logged = await startTestApp({ logStream: { write: (line) => void lines.push(line) } });
    try {
      const done = await logged.register(ana, password, 'android');
      await logged.request('GET', `/session?email=${ana}`, { token: done.body.token });
      await logged.db.close();
      const broken = await logged.request('POST', '/session', {
        body: { email: ana, password, client: 'web' },
      });
      expectError(broken, 500, 'INTERNAL_ERROR');
      expect(broken.text).not.toMatch(/select|users|connection|closed/i);
      expect((await logged.request('GET', '/health')).status).toBe(200);
      expectError(await logged.request('GET', '/ready'), 503, 'INTERNAL_ERROR');
      const all = lines.join('');
      expect(all).toContain('/session');
      const { token, deviceToken } = done.body;
      for (const secret of [ana, password, token, deviceToken, await logged.codeFor(ana)]) {
        expect(all).not.toContain(secret);
      }
    } finally {
      await logged.app.close();
    }
  });
});
