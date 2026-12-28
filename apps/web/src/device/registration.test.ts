import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../testing/memory.ts';
import type { SyncLocks } from '../sync/lock.ts';
import { createDevice } from './registration.ts';

const visits = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
];
const deviceId = '99999999-9999-4999-8999-999999999999';

function sharedLock(): SyncLocks {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    request<T>(_name: string, callback: () => Promise<T>): Promise<T> {
      const run = tail.then(callback);
      tail = run.catch(() => undefined);
      return run;
    },
  };
}

/** Como o servidor: sem cookie nasce um aparelho; com cookie é o mesmo. */
function server() {
  /** `keeps: false` é o navegador que não guarda o cookie do aparelho. */
  const state = { cookie: false, created: 0, calls: 0, visit: 0, status: 200, keeps: true };
  const send = vi.fn<typeof fetch>(async (url) => {
    // A conferência do cookie: só o aparelho reconhecido lê como visitante.
    if (String(url).endsWith('/flui'))
      return new Response('{}', { status: state.cookie ? 200 : 401 });
    const hadCookie = state.cookie;
    state.calls += 1;
    await Promise.resolve();
    if (state.status !== 200) return new Response('{}', { status: state.status });
    if (!hadCookie) state.created += 1;
    state.cookie = state.keeps;
    return Response.json({ deviceId, visit: visits[state.visit] });
  });
  return { send, spy: send, state };
}

const make = (api: ReturnType<typeof server>, storage = memoryStorage(), locks = sharedLock()) =>
  createDevice({ storage, locks, send: api.send, locale: () => 'pt-BR' });

describe('registro do aparelho', () => {
  it('registra ao abrir como web, sem token no corpo, e guarda só a visita', async () => {
    const api = server();
    const storage = memoryStorage();
    const device = make(api, storage);
    expect(device.visit()).toBeNull();
    expect(await device.ready()).toBe(true);
    expect(await device.ready()).toBe(true);
    expect(api.state.calls).toBe(1);
    expect(device.visit()).toBe(visits[0]);
    const [url, init] = api.spy.mock.calls[0]!;
    expect(String(url)).toBe('/api/device/registration');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin' });
    expect(JSON.parse(String(init!.body))).toEqual({
      client: 'web',
      appVersion: expect.any(String),
      locale: 'pt-BR',
    });
    const stored = Array.from({ length: storage.length }, (_, i) =>
      storage.getItem(storage.key(i)!),
    ).join(' ');
    expect(stored).toContain(visits[0]);
    expect(stored).not.toContain(deviceId);
  });

  it('duas abas abrindo juntas ficam com um aparelho só', async () => {
    const api = server();
    const storage = memoryStorage();
    const locks = sharedLock();
    await Promise.all([make(api, storage, locks).ready(), make(api, storage, locks).ready()]);
    expect(api.state.created).toBe(1);
  });

  it('sem Web Locks, duas abas também não criam dois aparelhos', async () => {
    const api = server();
    const storage = memoryStorage();
    const open = () =>
      createDevice({ storage, locks: null, send: api.send, locale: () => 'pt-BR' }).ready();
    await Promise.all([open(), open()]);
    expect(api.state.created).toBe(1);
  });

  it('renovar esquece a visita antiga na hora e guarda a nova', async () => {
    const api = server();
    const device = make(api);
    await device.ready();
    api.state.visit = 1;
    const renewing = device.renew();
    expect(device.visit()).toBeNull();
    await renewing;
    expect(device.visit()).toBe(visits[1]);
  });

  it('resposta pedida antes de entrar ou sair não devolve a visita antiga', async () => {
    const api = server();
    const device = make(api);
    const first = device.ready();
    api.state.visit = 2;
    await device.renew();
    await first;
    expect(device.visit()).toBe(visits[2]);
  });

  it('falha não entra em laço e a próxima chamada tenta de novo', async () => {
    const api = server();
    api.state.status = 401;
    const device = make(api);
    expect(await device.ready()).toBe(false);
    expect(api.state.calls).toBe(1);
    api.state.status = 200;
    expect(await device.ready()).toBe(true);
  });

  it('registra de novo se a visita sumiu do navegador', async () => {
    const api = server();
    const storage = memoryStorage();
    const device = make(api, storage);
    await device.ready();
    storage.clear();
    expect(await device.ready()).toBe(true);
    expect(device.visit()).toBe(visits[0]);
  });

  it('confere que o navegador guardou o cookie antes de prometer alguma coisa', async () => {
    const api = server();
    const device = make(api);
    expect(device.kept!()).toBe('unknown');
    await device.ready();
    expect(device.kept!()).toBe('kept');
  });

  it('sem cookie, não guarda a visita nem registra de novo a cada leitura', async () => {
    const api = server();
    api.state.keeps = false;
    const device = make(api);
    const seen: string[] = [];
    const states: string[] = [];
    device.subscribe((visit) => seen.push(visit));
    device.watch!(() => states.push(device.kept!()));
    expect(await device.ready()).toBe(false);
    expect(device.kept!()).toBe('refused');
    expect(states).toContain('refused');
    expect(device.visit()).toBeNull();
    expect(seen).toEqual([]);
    await device.ready();
    await device.recover();
    expect(api.state.calls).toBe(1);
  });

  it('com o armazenamento cheio, a visita vale enquanto a página estiver aberta', async () => {
    const api = server();
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError');
    };
    const device = make(api, storage);
    expect(await device.ready()).toBe(true);
    expect(device.visit()).toBe(visits[0]);
    await device.ready();
    expect(api.state.calls).toBe(1);
  });

  it('avisa quem precisa carimbar a visita', async () => {
    const api = server();
    const device = make(api);
    const seen: string[] = [];
    device.subscribe((visit) => seen.push(visit));
    await device.ready();
    expect(seen).toEqual([visits[0]]);
  });
});
