// Limites de tentativas e aparelho conhecido, com IPs diferentes atrás de um proxy de confiança.
import { deviceHeader } from '@fluengo/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimits } from './db/schema.ts';
import { startTestApp, type Reply, type RequestOptions, type TestApp } from './testing.ts';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 30_000 });

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp({ env: { TRUST_PROXY: '127.0.0.1' } });
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await t.reset();
});

const ana = 'ana@example.com';
const password = 'senha-segura-1';
const victim = '198.51.100.7';
const attacker = '203.0.113.1';
const other = (n: number) => `203.0.113.${n + 10}`;

type Kind = 'registration' | 'password-reset';
type Extra = Pick<RequestOptions, 'cookie' | 'token' | 'headers'>;

const from = (ip: string, method: string, path: string, body?: unknown, extra: Extra = {}) =>
  t.request(method, path, {
    ...extra,
    body,
    headers: { ...extra.headers, 'x-forwarded-for': ip },
  });
const login = (ip: string, secret = password, extra: Extra = {}, client = 'web') =>
  from(ip, 'POST', '/session', { email: ana, password: secret, client }, extra);
const requestCode = (ip: string, kind: Kind, extra: Extra = {}, email = ana) =>
  from(ip, 'POST', `/account/${kind}`, { email }, extra);
const confirm = (
  ip: string,
  kind: Kind,
  sent: { requestId: string; code: string },
  extra: Extra = {},
  email = ana,
) =>
  from(ip, 'POST', `/account/${kind}/confirm`, { ...sent, email, password, client: 'web' }, extra);
async function ask(ip: string, kind: Kind, extra: Extra = {}, email = ana) {
  const reply = await requestCode(ip, kind, extra, email);
  expect(reply.status).toBe(202);
  return { requestId: reply.body.requestId as string, code: await t.codeFor(email) };
}
const guess = (requestId: string) => ({ requestId, code: '000000' });
const statuses = async (count: number, send: (i: number) => Promise<Reply>) => {
  const all = [];
  for (let i = 0; i < count; i++) all.push((await send(i)).status);
  return all;
};
const times = <T>(count: number, value: T) => Array<T>(count).fill(value);

const deviceCookie = (reply: Reply) =>
  reply.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith('fluengo_device='))!
    .split(';')[0]!;

/** Esgota o teto total da conta usando IPs que não são o da vítima. */
const exhaustLogin = () => statuses(40, (i) => login(other(Math.floor(i / 10)), 'errada-errada'));
const exhaustRequests = () =>
  statuses(20, (i) => requestCode(other(Math.floor(i / 5)), 'password-reset'));
const exhaustConfirms = () =>
  statuses(30, (i) => confirm(other(Math.floor(i / 10)), 'password-reset', guess('x'.repeat(43))));

it('um IP atacando por duas janelas não tranca a vítima em outro IP', async () => {
  await t.register(ana);
  await t.db.clearRateLimits();
  for (let window = 0; window < 2; window++) {
    const logins = await statuses(15, () => login(attacker, 'errada-errada'));
    expect(logins).toEqual([...times(10, 401), ...times(5, 429)]);

    const own = await requestCode(attacker, 'password-reset');
    const requests = await statuses(7, () => requestCode(attacker, 'password-reset'));
    expect([own.status, ...requests]).toEqual([...times(5, 202), ...times(3, 429)]);

    const confirms = await statuses(15, () =>
      confirm(attacker, 'password-reset', guess(own.body.requestId)),
    );
    expect(confirms).toEqual([...times(10, 400), ...times(5, 429)]);

    expect((await login(victim)).status).toBe(200);
    const sent = await ask(victim, 'password-reset');
    expect((await confirm(victim, 'password-reset', sent)).status).toBe(200);

    expect((await login(attacker)).status).toBe(429);
    t.advance(3601);
  }
});

describe('teto total por conta', () => {
  it('barra IP novo, mas não o aparelho conhecido (web e Android)', async () => {
    await t.register(ana);
    const web = await login(victim);
    const app = await login(victim, password, {}, 'android');
    const [setCookie] = web.headers.getSetCookie().filter((c) => c.startsWith('fluengo_device='));
    for (const part of ['HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=15552000']) {
      expect(setCookie).toContain(part);
    }
    await t.db.clearRateLimits();

    expect(await exhaustLogin()).toEqual(times(40, 401));
    expect((await login(victim)).status).toBe(429);
    expect((await login(victim, password, { cookie: deviceCookie(web) })).status).toBe(200);
    const header = { headers: { [deviceHeader]: app.body.deviceToken as string } };
    expect((await login(victim, password, header, 'android')).status).toBe(200);
  });

  it('o aparelho conhecido também recupera a senha', async () => {
    await t.register(ana);
    const device = { cookie: deviceCookie(await login(victim)) };
    await t.db.clearRateLimits();

    expect(await exhaustRequests()).toEqual(times(20, 202));
    expect((await requestCode(victim, 'password-reset')).status).toBe(429);
    expect(await exhaustConfirms()).toEqual(times(30, 400));
    const sent = await ask(victim, 'password-reset', device);
    expect((await confirm(victim, 'password-reset', sent)).status).toBe(429);
    expect((await confirm(victim, 'password-reset', sent, device)).status).toBe(200);
  });

  it('o teto de confirmações soma cadastro e recuperação: no máximo 30 por hora', async () => {
    await t.register(ana);
    await t.db.clearRateLimits();
    await exhaustConfirms();
    expect((await confirm(victim, 'registration', guess('x'.repeat(43)))).status).toBe(429);
    t.advance(3601);
    expect((await confirm(victim, 'registration', guess('x'.repeat(43)))).status).toBe(400);
  });
});

describe('teto de 24 horas', () => {
  const hour = () => t.advance(3601);

  it('um só IP para no próprio teto e não gasta o dia da conta de outra pessoa', async () => {
    await t.register(ana);
    await t.db.clearRateLimits();
    const asked = [];
    for (let i = 0; i < 5; i++) {
      asked.push(...(await statuses(5, () => requestCode(attacker, 'password-reset'))));
      hour();
    }
    expect(asked).toEqual([...times(15, 202), ...times(10, 429)]);
    const sent = await ask(victim, 'password-reset');
    expect((await confirm(victim, 'password-reset', sent)).status).toBe(200);
    t.advance(24 * 3600);
    expect((await requestCode(attacker, 'password-reset')).status).toBe(202);
  });

  it('vários IPs param em 50 códigos por conta; o aparelho conhecido continua', async () => {
    await t.register(ana);
    const device = { cookie: deviceCookie(await login(victim)) };
    await t.db.clearRateLimits();
    const asked = [];
    for (let i = 0; i < 3; i++) {
      asked.push(
        ...(await statuses(20, (n) =>
          requestCode(other(i * 4 + Math.floor(n / 5)), 'password-reset'),
        )),
      );
      hour();
    }
    expect(asked).toEqual([...times(50, 202), ...times(10, 429)]);
    expect((await requestCode(victim, 'password-reset')).status).toBe(429);
    expect((await requestCode(victim, 'password-reset', device)).status).toBe(202);
  });

  it('os palpites de código param em 200 por conta', async () => {
    const tried = [];
    for (let i = 0; i < 7; i++) {
      tried.push(
        ...(await statuses(30, (n) =>
          confirm(other(i * 3 + Math.floor(n / 10)), 'password-reset', guess('x'.repeat(43))),
        )),
      );
      hour();
    }
    expect(tried).toEqual([...times(200, 400), ...times(10, 429)]);
  });

  it('o total de códigos enviados no dia vale para todas as contas', async () => {
    expect((await requestCode(victim, 'registration')).status).toBe(202);
    const total = eq(rateLimits.key, 'code-request:everyone:day');
    await t.db.orm.update(rateLimits).set({ count: 2999 }).where(total);
    const next = (i: number) => requestCode(other(i), 'registration', {}, `p${i}@example.com`);
    expect(await statuses(2, next)).toEqual([202, 429]);
    t.advance(24 * 3600 + 1);
    expect((await next(3)).status).toBe(202);
  });
});

describe('aparelho conhecido', () => {
  const known = async (extra: Extra = {}) => deviceCookie(await login(victim, password, extra));
  const barred = async (cookie: string, secret = password) => {
    await t.db.clearRateLimits();
    await exhaustLogin();
    return (await login(victim, secret, { cookie })).status;
  };

  it('não autentica nada sozinho', async () => {
    await t.register(ana);
    const cookie = await known();
    expect((await from(victim, 'GET', '/session', undefined, { cookie })).body.user).toBeNull();
    expect((await from(victim, 'GET', '/account/export', undefined, { cookie })).status).toBe(401);
  });

  it('só vale para a conta em que entrou', async () => {
    await t.register('bia@example.com');
    const bia = await from(victim, 'POST', '/session', {
      email: 'bia@example.com',
      password,
      client: 'web',
    });
    await t.register(ana);
    expect(await barred(deviceCookie(bia))).toBe(429);
  });

  it('continua o mesmo nas entradas seguintes e tem contador próprio', async () => {
    await t.register(ana);
    const cookie = await known();
    expect(await known({ cookie })).toBe(cookie);
    await t.db.clearRateLimits();
    const tries = await statuses(11, () => login(victim, 'errada-errada', { cookie }));
    expect(tries).toEqual([...times(10, 401), 429]);
    expect((await login(attacker)).status).toBe(200);
  });

  it('um identificador inventado não vale', async () => {
    await t.register(ana);
    expect(await barred(`fluengo_device=${'z'.repeat(43)}`)).toBe(429);
  });

  it('expira', async () => {
    await t.register(ana);
    const cookie = await known();
    t.advance(180 * 24 * 3600 + 1);
    expect(await barred(cookie)).toBe(429);
  });

  it.each(['trocar a senha', 'recuperar a senha', 'sair de todos'])(
    'é revogado ao %s',
    async (action) => {
      await t.register(ana);
      const entered = await login(victim);
      const cookie = deviceCookie(entered);
      const session = { cookie: entered.cookie };
      let secret = password;
      if (action === 'trocar a senha') {
        secret = 'outra-senha-22';
        const body = { currentPassword: password, newPassword: secret };
        expect((await from(victim, 'PUT', '/account/password', body, session)).status).toBe(204);
      } else if (action === 'recuperar a senha') {
        const sent = await ask(attacker, 'password-reset');
        expect((await confirm(attacker, 'password-reset', sent)).status).toBe(200);
      } else {
        expect((await from(victim, 'DELETE', '/sessions', undefined, session)).status).toBe(204);
      }
      expect(await barred(cookie, secret)).toBe(429);
    },
  );
});

it('uma sala de 40 pessoas no mesmo IP consegue se cadastrar', async () => {
  for (let i = 0; i < 40; i++) {
    const email = `aluno${i}@example.com`;
    const sent = await ask(victim, 'registration', {}, email);
    expect((await confirm(victim, 'registration', sent, {}, email)).status).toBe(200);
  }
});

describe('limite por IP na entrada', () => {
  const room = '192.0.2.40';
  const enter = (email: string, secret = password) =>
    from(room, 'POST', '/session', { email, password: secret, client: 'web' });
  /** Senhas erradas, cada uma em uma conta diferente. */
  const sprayed = (count: number, tag: string) =>
    Promise.all(
      Array.from({ length: count }, (_, i) => enter(`${tag}${i}@example.com`, 'errada-errada')),
    ).then((replies) => replies.map((reply) => reply.status));
  const tally = (all: number[]) =>
    all.reduce<Record<number, number>>((sum, s) => ({ ...sum, [s]: (sum[s] ?? 0) + 1 }), {});

  it('40 pessoas com a senha certa no mesmo IP entram, em sequência e juntas', async () => {
    const emails = Array.from({ length: 40 }, (_, i) => `aluno${i}@example.com`);
    for (const email of emails) {
      const sent = await ask(room, 'registration', {}, email);
      expect((await confirm(room, 'registration', sent, {}, email)).status).toBe(200);
    }
    // 120 entradas certas na mesma janela, acima do teto de 100: só passam se o acerto não gasta.
    for (let round = 0; round < 2; round++) {
      const inTurn = await statuses(40, (i) => enter(emails[i]!));
      expect(tally(inTurn)).toEqual({ 200: 40 });
    }
    const together = await Promise.all(emails.map((email) => enter(email)));
    expect(tally(together.map((reply) => reply.status))).toEqual({ 200: 40 });
    // No runner com PostgreSQL leva mais de 70 s.
  }, 240_000);

  it('uma pessoa entra mais vezes que o teto da conta: acerto não gasta', async () => {
    await t.register(ana);
    expect(tally(await statuses(45, () => enter(ana)))).toEqual({ 200: 45 });
  });

  it('erros em paralelo contra muitas contas param no teto', async () => {
    expect(tally(await sprayed(110, 'alvo'))).toEqual({ 401: 100, 429: 10 });
  });

  it('entrar na própria conta não libera as falhas já contadas', async () => {
    await t.register(ana);
    for (let part = 0; part < 3; part++) {
      expect(tally(await sprayed(33, `lote${part}-`))).toEqual({ 401: 33 });
      expect((await enter(ana)).status).toBe(200);
    }
    expect((await enter('ultima@example.com', 'errada-errada')).status).toBe(401);
    expect((await enter('demais@example.com', 'errada-errada')).status).toBe(429);
    expect((await enter(ana)).status).toBe(429);
  });
});

describe('IPv6', () => {
  const attempts = async (address: (i: number) => string) =>
    statuses(11, (i) => login(address(i), 'errada-errada'));

  it('conta a rede /64 como um só IP', async () => {
    const same = await attempts((i) => `2001:db8:1:2::${(i + 1).toString(16)}`);
    expect(same).toEqual([...times(10, 401), 429]);
    expect((await login('2001:db8:1:3::1', 'errada-errada')).status).toBe(401);
  });

  it('mantém o mesmo contador para as duas representações de um IPv4', async () => {
    const { ipKey } = await import('./security.ts');
    expect(ipKey('::ffff:192.0.2.1')).toBe(ipKey('192.0.2.1'));
    expect(ipKey('::ffff:c000:201')).toBe(ipKey('192.0.2.1'));
  });

  it('não junta os IPv4 escritos como IPv6', async () => {
    await attempts(() => '::ffff:203.0.113.1');
    expect((await login('::ffff:203.0.113.2', 'errada-errada')).status).toBe(401);
  });
});
