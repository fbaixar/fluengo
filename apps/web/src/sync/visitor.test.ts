// Visitante no servidor: a fila sai com a visita em que foi feita, e a recusa da visita decide de
// quem ela é (`docs/dispositivos.md`, "Visita").
import { syncRequestSchema, visitHeader } from '@fluengo/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { completeLesson, testGuest } from '../testing/guest.ts';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSync, type Sync, type SyncOptions } from './index.ts';

const V1 = '11111111-1111-4111-8111-111111111111';
const V2 = '22222222-2222-4222-8222-222222222222';
const done = { lessonId: lesson.id, lessonVersion: version };
const event = () => ({
  kind: 'lessonCompleted' as const,
  eventId: crypto.randomUUID(),
  occurredAt: new Date().toISOString(),
  ...done,
});

interface Post {
  who: string;
  visit: string | undefined;
  guest: boolean | undefined;
  ids: string[];
}

/** Como o servidor: visitante só grava na visita em curso; conta não grava a visita de outra. */
function server() {
  const state = {
    user: null as string | null,
    visit: V1,
    claimed: new Map<string, string>(),
    unknown: false,
  };
  const posts: Post[] = [];
  const applied: Post[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session'))
      return Response.json({
        user: state.user && { id: state.user, email: 'a@example.com', role: 'user' },
      });
    const headers = init!.headers as Record<string, string>;
    const body = syncRequestSchema.parse(JSON.parse(String(init!.body)));
    const who = headers['x-fluengo-expected-user']!;
    const visit = headers[visitHeader];
    const post = { who, visit, guest: body.guest, ids: body.events.map((e) => e.eventId) };
    posts.push(post);
    const refused = () =>
      Response.json({ error: { code: 'ACCOUNT_CHANGED', message: 'outra' } }, { status: 409 });
    if (who === 'guest') {
      if (state.unknown) return new Response('{}', { status: 401 });
      if (state.user || visit !== state.visit) return refused();
    } else {
      if (who !== state.user) return refused();
      if (visit && state.claimed.has(visit) && state.claimed.get(visit) !== who) return refused();
    }
    applied.push(post);
    return Response.json({
      results: body.events.map((e) => ({ eventId: e.eventId, status: 'applied' })),
    });
  }) as typeof fetch;
  return {
    state,
    posts,
    applied,
    send,
    /** Entrar passa a visita em curso para a conta e abre outra. */
    signIn(user: string) {
      state.claimed.set(state.visit, user);
      state.visit = crypto.randomUUID();
      state.user = user;
    },
    receivers: (id: string) => applied.filter((p) => p.ids.includes(id)).map((p) => p.who),
  };
}

const created: Sync[] = [];
afterEach(() => {
  for (const sync of created.splice(0)) sync.dispose();
});
function make(options: SyncOptions) {
  const sync = createSync({ locks: null, lockSettleMs: 0, autoSync: false, ...options });
  created.push(sync);
  return sync;
}
function open(api = server(), options: SyncOptions = {}) {
  const storage = memoryStorage();
  const guest = testGuest(storage);
  const visit = { current: V1 as string | null };
  const closed = vi.fn(() => {
    visit.current = null;
  });
  const sync = make({
    storage,
    guestStore: guest,
    send: api.send,
    visit: () => visit.current,
    onVisitClosed: closed,
    ...options,
  });
  return { api, storage, guest, sync, visit, closed };
}

describe('visitante no servidor', () => {
  it('envia como guest, com a visita do momento e sem guest:true', async () => {
    const { api, sync } = open();
    sync.setAccount(null);
    const made = event();
    expect(sync.enqueue(made)).toBe('saved');
    expect(sync.getState().pending).toBe(1);
    await sync.flush();
    expect(api.applied).toEqual([
      { who: 'guest', visit: V1, guest: undefined, ids: [made.eventId] },
    ]);
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
  });

  it('antes do registro responder, guarda; a visita que chega vai no evento', async () => {
    const { api, sync, visit } = open();
    visit.current = null;
    sync.setAccount(null);
    sync.enqueue(event());
    await sync.flush();
    expect(api.posts).toEqual([]);
    expect(sync.getState().pending).toBe(1);
    visit.current = V1;
    sync.stamp(V1);
    await sync.flush();
    expect(api.applied).toMatchObject([{ who: 'guest', visit: V1 }]);
  });

  it('o progresso que já estava no navegador sobe uma vez, com os mesmos eventId', async () => {
    const storage = memoryStorage();
    const old = testGuest(storage);
    old.completeLesson(done);
    old.completeLesson(done);
    const ids = old.syncBatches()[0]!.events.map((e) => e.eventId);
    const api = server();
    const guest = testGuest(storage);
    const sync = make({ storage, guestStore: guest, send: api.send, visit: () => V1 });
    sync.setAccount(null);
    expect(sync.getState().pending).toBe(2);
    sync.stamp(V1);
    await sync.flush();
    await sync.flush();
    expect(api.applied.map((p) => p.ids)).toEqual([ids]);
    expect(guest.syncBatches()).toEqual([]);
  });

  it('sem resposta, o progresso antigo continua no aparelho', async () => {
    const storage = memoryStorage();
    const guest = testGuest(storage);
    completeLesson(guest, done, V1);
    const sync = make({
      storage,
      guestStore: guest,
      send: (async () => new Response('{}', { status: 503 })) as typeof fetch,
    });
    sync.setAccount(null);
    await sync.flush();
    expect(guest.unsent()).toBe(1);
  });

  it('409 de visitante: a visita fecha, registra de novo e o evento espera uma conta', async () => {
    const { api, sync, closed, visit } = open();
    sync.setAccount(null);
    api.state.visit = V2;
    const made = event();
    sync.enqueue(made);
    await sync.flush();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(api.posts).toHaveLength(1);
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
    visit.current = V2;
    const next = event();
    sync.enqueue(next);
    await sync.flush();
    expect(api.receivers(next.eventId)).toEqual(['guest']);
    expect(api.receivers(made.eventId)).toEqual([]);
  });

  it('atrasado de A que B não pode enviar espera por A e nunca vai para B', async () => {
    const { api, sync, guest } = open();
    sync.setAccount(null);
    const made = event();
    sync.enqueue(made);
    // A entrou neste aparelho por outro caminho; a fila daqui ainda não sabe.
    api.signIn('a');
    api.signIn('b');
    sync.adopt('b');
    sync.setAccount('b');
    await sync.flush();
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
    expect(api.receivers(made.eventId)).toEqual([]);
    expect(guest.unsent()).toBe(1);
    await sync.flush();
    expect(api.posts).toHaveLength(1);

    api.state.user = 'a';
    sync.adopt('a');
    sync.setAccount('a');
    await sync.flush();
    expect(api.receivers(made.eventId)).toEqual(['a']);
    expect(api.applied[0]).toMatchObject({ visit: V1, guest: true });
  });

  it('o que o visitante fez antes de A entrar é de A, mesmo que A saia sem enviar', async () => {
    const { api, sync, visit } = open();
    visit.current = null;
    sync.setAccount(null);
    const made = event();
    sync.enqueue(made);
    api.signIn('a');
    sync.adopt('a');
    sync.setAccount('a');
    sync.setAccount(null);
    api.signIn('b');
    sync.adopt('b');
    sync.setAccount('b');
    await sync.flush();
    expect(api.receivers(made.eventId)).toEqual([]);
    api.state.user = 'a';
    sync.setAccount('a');
    await sync.flush();
    expect(api.receivers(made.eventId)).toEqual(['a']);
  });

  it('um lote leva uma visita só', async () => {
    const { api, sync, guest } = open();
    completeLesson(guest, done, V1);
    completeLesson(guest, done, V2);
    api.signIn('a');
    sync.adopt('a');
    sync.setAccount('a');
    await sync.flush();
    expect(api.applied.map((p) => [p.visit, p.ids.length])).toEqual([
      [V1, 1],
      [V2, 1],
    ]);
  });

  it('401 registra de novo uma vez só, sem laço', async () => {
    const again = vi.fn(async () => true);
    const { api, sync } = open(server(), { onUnauthorized: again });
    api.state.unknown = true;
    sync.setAccount(null);
    sync.enqueue(event());
    const state = await sync.flush();
    expect(again).toHaveBeenCalledTimes(1);
    expect(api.posts).toHaveLength(2);
    expect(state).toMatchObject({ status: 'failed', failure: 'server', pending: 1 });
  });

  it('fila com mais de 180 dias não sobe mais e continua no aparelho', async () => {
    let now = Date.now();
    const storage = memoryStorage();
    const guest = testGuest(storage);
    const id = completeLesson(guest, done, V1);
    now += 181 * 24 * 60 * 60 * 1000;
    const api = server();
    const sync = make({ storage, guestStore: guest, send: api.send, now: () => now });
    sync.setAccount(null);
    await sync.flush();
    expect(api.posts).toEqual([]);
    expect(guest.onDevice(id)).toBe(true);
    expect(sync.getState().pending).toBe(0);
  });

  it('com envio automático, o que espera a visita não faz o envio girar em falso', async () => {
    const api = server();
    const storage = memoryStorage();
    const guest = testGuest(storage);
    const locks = vi.fn(<T>(_name: string, work: () => Promise<T>) => work());
    const sync = make({
      storage,
      guestStore: guest,
      send: api.send,
      autoSync: true,
      locks: { request: locks as never },
    });
    sync.setAccount(null);
    sync.enqueue(event());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(locks.mock.calls.length).toBeLessThan(3);
  });
});
