import { syncRequestSchema, type SyncEvent, type SyncResponse } from '@fluengo/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGuestStore, type GuestStore } from '../storage/guest.ts';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSync, type Sync, type SyncOptions, type SyncState } from './index.ts';
import type { SyncLocks } from './lock.ts';
import { guestStorageKey } from './guest-ack.ts';
import { syncEventPrefix, syncStorageKey } from './storage.ts';

type Sent = {
  url: string;
  body: ReturnType<typeof syncRequestSchema.parse>;
};

const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, ...(headers ? { headers } : {}) });

const applied = (events: readonly SyncEvent[]): SyncResponse => ({
  results: events.map((event) => ({ eventId: event.eventId, status: 'applied' as const })),
});

const doneEvent = (
  eventId: string = crypto.randomUUID(),
  occurredAt: string = new Date().toISOString(),
): SyncEvent => ({
  kind: 'lessonCompleted',
  eventId,
  lessonId: lesson.id,
  lessonVersion: version,
  occurredAt,
});

function answerEvent() {
  return {
    lessonId: lesson.id,
    lessonVersion: version,
    stepId: 's04',
    answer: { type: 'choose' as const, optionId: 'a' },
  };
}

function persistedEventIds(storage: Storage): string[] {
  const ids: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(syncEventPrefix)) continue;
    try {
      const saved = JSON.parse(storage.getItem(key) ?? '') as { event?: { eventId?: string } };
      if (typeof saved.event?.eventId === 'string') ids.push(saved.event.eventId);
    } catch {
      // chave corrompida não esconde as válidas
    }
  }
  return ids;
}

function testLocks(): SyncLocks {
  let tail: Promise<void> = Promise.resolve();
  return {
    request<T>(_name: string, callback: () => Promise<T>): Promise<T> {
      const run = tail.then(callback);
      tail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
  };
}

type FakeServer = {
  send: typeof fetch;
  sent: Sent[];
  sessionGets: string[];
  setSession(userId: string | null): void;
};

const serverBySend = new WeakMap<typeof fetch, FakeServer>();

const sessionUser = (id: string) => ({ id, email: 'sync@example.com', role: 'user' as const });

function fakeServer(
  handler?: (sent: Sent, call: number) => Response | Promise<Response>,
  options: {
    session?: string | null;
    sessionHandler?: (call: number) => Response | Promise<Response>;
  } = {},
): FakeServer {
  const sent: Sent[] = [];
  const sessionGets: string[] = [];
  let current: ReturnType<typeof sessionUser> | null = options.session
    ? sessionUser(options.session)
    : null;
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'GET' && url.endsWith('/session')) {
      sessionGets.push(url);
      if (options.sessionHandler) return options.sessionHandler(sessionGets.length);
      return json({ user: current });
    }
    const body = syncRequestSchema.parse(JSON.parse(String(init?.body ?? '{}')));
    const entry: Sent = { url, body };
    sent.push(entry);
    if (handler) return handler(entry, sent.length);
    return json(applied(body.events));
  }) as typeof fetch;
  const server: FakeServer = {
    send,
    sent,
    sessionGets,
    setSession(userId) {
      current = userId ? sessionUser(userId) : null;
    },
  };
  serverBySend.set(send, server);
  return server;
}

const created: Sync[] = [];
afterEach(() => {
  for (const sync of created.splice(0)) sync.dispose();
  vi.useRealTimers();
});

function makeSync(send: typeof fetch, options: Partial<SyncOptions> = {}): Sync {
  const sync = createSync({
    storage: memoryStorage(),
    send,
    locks: testLocks(),
    autoSync: false,
    ...options,
  });
  const server = serverBySend.get(send);
  if (server) {
    const setAccount = sync.setAccount.bind(sync);
    sync.setAccount = (userId) => {
      server.setSession(userId);
      setAccount(userId);
    };
  }
  created.push(sync);
  return sync;
}

function track(sync: Sync): Sync {
  created.push(sync);
  return sync;
}

describe('envio do progresso guardado', () => {
  it('sobe o visitante com guest:true antes do que foi feito na conta', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answerEvent());
    guest.recordAnswer(answerEvent());
    const { send, sent } = fakeServer();
    const sync = makeSync(send, { storage, guestStore: guest });
    sync.setAccount('user-1');
    const accountA = doneEvent();
    const accountB = doneEvent();
    expect(sync.enqueue(accountA)).toBe('saved');
    expect(sync.enqueue(accountB)).toBe('saved');
    expect(sync.getState()).toMatchObject({ status: 'pending', pending: 4, saved: true });

    const final = await sync.flush();
    expect(final).toMatchObject({ status: 'idle', pending: 0, rejected: 0, saved: true });
    expect(sent).toHaveLength(2);
    expect(sent[0]!.body.guest).toBe(true);
    expect(sent[0]!.body.events).toHaveLength(2);
    expect(sent[1]!.body.guest).toBeUndefined();
    expect(sent[1]!.body.events.map((event) => event.eventId)).toEqual([
      accountA.eventId,
      accountB.eventId,
    ]);
    expect(guest.syncBatches()).toEqual([]);
    expect(storage.getItem(guestStorageKey)).not.toContain(accountA.eventId);
  });

  it('separa o evento recusado com o motivo e não trava a fila', async () => {
    const events = [doneEvent(), doneEvent(), doneEvent()];
    const { send, sent } = fakeServer((entry) => {
      if (entry.body.events.some((event) => event.eventId === events[1]!.eventId)) {
        return json({
          results: [
            { eventId: events[0]!.eventId, status: 'applied' },
            { eventId: events[1]!.eventId, status: 'rejected', code: 'NOT_FOUND' },
            { eventId: events[2]!.eventId, status: 'applied' },
          ],
        });
      }
      return json(applied(entry.body.events));
    });
    const sync = makeSync(send);
    sync.setAccount('user-1');
    for (const event of events) sync.enqueue(event);

    const first = await sync.flush();
    expect(first).toMatchObject({ status: 'idle', pending: 0, rejected: 1 });
    expect(sync.rejectedEvents()).toMatchObject([
      { eventId: events[1]!.eventId, code: 'NOT_FOUND', event: events[1] },
    ]);
    expect(sent).toHaveLength(1);

    const next = doneEvent();
    sync.enqueue(next);
    await sync.flush();
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.events.map((event) => event.eventId)).toEqual([next.eventId]);
    expect(sync.getState().pending).toBe(0);
  });

  it('só apaga do aparelho o evento que o servidor confirmou, um por um', async () => {
    const events = [doneEvent(), doneEvent(), doneEvent()];
    const { send } = fakeServer(() =>
      json({
        results: [
          { eventId: events[0]!.eventId, status: 'applied' },
          // o do meio não veio na resposta: fica guardado
          { eventId: events[2]!.eventId, status: 'duplicate' },
        ],
      }),
    );
    const storage = memoryStorage();
    const sync = makeSync(send, { storage });
    sync.setAccount('user-1');
    for (const event of events) sync.enqueue(event);

    const partial = await sync.flush();
    expect(partial).toMatchObject({
      status: 'failed',
      pending: 1,
      failure: 'invalid-response',
    });
    expect(partial.retryAt).not.toBeNull();
    expect(sync.getState().pending).toBe(1);
    expect(persistedEventIds(storage)).toEqual([events[1]!.eventId]);
  });

  it('resposta perdida depois de o servidor gravar reenvia o mesmo eventId sem duplicar', async () => {
    const seen = new Set<string>();
    const { send, sent } = fakeServer((entry, call) => {
      for (const event of entry.body.events) seen.add(event.eventId);
      if (call === 1) throw new TypeError('rede caiu depois de gravar');
      return json({
        results: entry.body.events.map((event) => ({
          eventId: event.eventId,
          status: 'duplicate' as const,
        })),
      });
    });
    const events = [doneEvent(), doneEvent()];
    const sync = makeSync(send);
    sync.setAccount('user-1');
    for (const event of events) sync.enqueue(event);

    const lost = await sync.flush();
    expect(lost).toMatchObject({
      status: 'failed',
      pending: 2,
      failure: 'network',
    });
    expect(lost.retryAt).not.toBeNull();
    expect(seen.size).toBe(2);

    const retried = await sync.flush();
    expect(retried).toMatchObject({ status: 'idle', pending: 0 });
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.events.map((event) => event.eventId)).toEqual(
      sent[0]!.body.events.map((event) => event.eventId),
    );
    expect(seen.size).toBe(2);
  });

  it('envia lotes de até 200 em ordem e para no meio quando um lote falha', async () => {
    const events = Array.from({ length: 201 }, () => doneEvent());
    const { send, sent } = fakeServer((entry, call) => {
      if (call === 2) return json({ error: { code: 'INTERNAL_ERROR' } }, 500);
      return json(applied(entry.body.events));
    });
    const storage = memoryStorage();
    const sync = makeSync(send, { storage });
    sync.setAccount('user-1');
    for (const event of events) sync.enqueue(event);

    const broken = await sync.flush();
    expect(sent.map((entry) => entry.body.events.length)).toEqual([200, 1]);
    expect(sent[0]!.body.events.map((event) => event.eventId)).toEqual(
      events.slice(0, 200).map((event) => event.eventId),
    );
    expect(sent[1]!.body.events.map((event) => event.eventId)).toEqual([events[200]!.eventId]);
    expect(broken).toMatchObject({ status: 'failed', pending: 1, failure: 'server' });
    expect(persistedEventIds(storage)).toEqual([events[200]!.eventId]);

    const retried = await sync.flush();
    expect(retried).toMatchObject({ status: 'idle', pending: 0 });
    expect(sent).toHaveLength(3);
    expect(sent[2]!.body.events.map((event) => event.eventId)).toEqual([events[200]!.eventId]);
  });

  it('401 pausa sem perder nada e não repete sozinho', async () => {
    vi.useFakeTimers();
    const event = doneEvent();
    const { send, sent } = fakeServer((entry, call) =>
      call === 1
        ? json({ error: { code: 'UNAUTHENTICATED', message: 'Entre' } }, 401)
        : json(applied(entry.body.events)),
    );
    const storage = memoryStorage();
    const sync = makeSync(send, { storage, autoSync: true });
    sync.setAccount('user-1');
    sync.enqueue(event);

    const paused = await sync.flush();
    expect(paused).toMatchObject({ status: 'failed', pending: 1, failure: 'auth', retryAt: null });
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sent).toHaveLength(1);
    expect(sync.getState().pending).toBe(1);
    expect(persistedEventIds(storage)).toContain(event.eventId);

    sync.setAccount('user-1');
    await sync.flush();
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.events.map((item) => item.eventId)).toEqual([event.eventId]);
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
  });

  it('429 respeita Retry-After antes de tentar de novo', async () => {
    vi.useFakeTimers();
    const event = doneEvent();
    const { send, sent } = fakeServer((entry, call) =>
      call === 1
        ? json({ error: { code: 'RATE_LIMITED', message: 'Espere' } }, 429, { 'retry-after': '7' })
        : json(applied(entry.body.events)),
    );
    const sync = makeSync(send, { autoSync: true });
    sync.setAccount('user-1');
    sync.enqueue(event);

    const limited = await sync.flush();
    expect(limited).toMatchObject({ status: 'failed', pending: 1, failure: 'rate-limit' });
    expect(limited.retryAt).not.toBeNull();
    expect(sent).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(6999);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.events.map((item) => item.eventId)).toEqual([event.eventId]);
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
  });

  it('falhas seguidas usam espera crescente', async () => {
    vi.useFakeTimers();
    const { send, sent } = fakeServer(() =>
      json({ error: { code: 'INTERNAL_ERROR', message: 'Erro' } }, 500),
    );
    const sync = makeSync(send, { autoSync: true });
    sync.setAccount('user-1');
    sync.enqueue(doneEvent());

    await sync.flush();
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1999);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toHaveLength(3);
  });

  it('dispara ao voltar a conexão', async () => {
    const online = new EventTarget();
    let onlineFlag = false;
    const { send, sent } = fakeServer();
    const sync = makeSync(send, {
      autoSync: true,
      isOnline: () => onlineFlag,
      onlineTarget: online,
    });
    sync.setAccount('user-1');
    sync.enqueue(doneEvent());
    expect(sent).toHaveLength(0);
    expect(sync.getState().status).toBe('pending');

    onlineFlag = true;
    online.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(sync.getState().pending).toBe(0));
    expect(sent).toHaveLength(1);
  });

  it('nunca mistura pessoas entre contas, nem ao sair e entrar de novo', async () => {
    const { send, sent } = fakeServer();
    const storage = memoryStorage();
    const sync = makeSync(send, { storage });
    const a1 = doneEvent();
    const a2 = doneEvent();
    const b1 = doneEvent();
    sync.setAccount('user-a');
    sync.enqueue(a1);
    sync.enqueue(a2);
    sync.setAccount('user-b');
    sync.enqueue(b1);
    await sync.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.events.map((item) => item.eventId)).toEqual([b1.eventId]);

    sync.setAccount(null);
    expect(sync.enqueue(doneEvent())).toBe('no-account');
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });

    sync.setAccount('user-a');
    expect(sync.getState().pending).toBe(2);
    await sync.flush();
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.events.map((item) => item.eventId)).toEqual([a1.eventId, a2.eventId]);
    expect(persistedEventIds(storage)).toEqual([]);
  });

  it('aborta o envio em andamento ao trocar de conta sem subir o evento para outra', async () => {
    let startedResolve!: () => void;
    const started = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });
    let aborted = false;
    let session = 'user-a';
    const a = doneEvent();
    const b = doneEvent();
    const sent: Sent[] = [];
    const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'GET' && url.endsWith('/session')) {
        return json({ user: session ? sessionUser(session) : null });
      }
      const body = syncRequestSchema.parse(JSON.parse(String(init?.body ?? '{}')));
      sent.push({ url, body });
      if (sent.length === 1) {
        const signal = init?.signal;
        startedResolve();
        return await new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      return json(applied(body.events));
    }) as typeof fetch;
    const sync = makeSync(send);
    const setAccount = sync.setAccount.bind(sync);
    sync.setAccount = (userId) => {
      session = userId ?? '';
      setAccount(userId);
    };
    sync.setAccount('user-a');
    sync.enqueue(a);
    const pA = sync.flush();
    await started;
    sync.setAccount('user-b');
    expect(aborted).toBe(true);
    sync.enqueue(b);
    const pB = sync.flush();
    await pA;
    const finalB = await pB;
    expect(sent).toHaveLength(2);
    expect(sent[0]!.body.events.map((item) => item.eventId)).toEqual([a.eventId]);
    expect(sent[1]!.body.events.map((item) => item.eventId)).toEqual([b.eventId]);
    expect(finalB).toMatchObject({ status: 'idle', pending: 0 });
    sync.setAccount('user-a');
    expect(sync.getState().pending).toBe(1);
  });

  it('armazenamento cheio mantém o evento na fila em memória e avisa saved:false', async () => {
    const storage = memoryStorage();
    const originalSet = storage.setItem.bind(storage);
    let full = true;
    storage.setItem = (key, value) => {
      if (full && key.startsWith(syncEventPrefix)) throw new Error('QuotaExceededError');
      originalSet(key, value);
    };
    const { send, sent } = fakeServer();
    const sync = makeSync(send, { storage });
    sync.setAccount('user-1');
    const event = doneEvent();
    expect(sync.enqueue(event)).toBe('memory');
    expect(sync.getState()).toMatchObject({ status: 'pending', pending: 1, saved: false });
    await sync.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.events.map((item) => item.eventId)).toEqual([event.eventId]);
    expect(sync.getState()).toMatchObject({ pending: 0, saved: false });

    full = false;
    expect(sync.enqueue(doneEvent())).toBe('saved');
    expect(sync.getState().saved).toBe(true);
  });

  it('se a confirmação não puder ser apagada do aparelho, reenviar depois usa o mesmo eventId', async () => {
    const storage = memoryStorage();
    const originalRemove = storage.removeItem.bind(storage);
    let failRemove = false;
    storage.removeItem = (key) => {
      if (failRemove && key.startsWith(syncEventPrefix)) throw new Error('QuotaExceededError');
      originalRemove(key);
    };
    const { send, sent } = fakeServer((entry, call) =>
      call === 1
        ? json(applied(entry.body.events))
        : json({
            results: entry.body.events.map((event) => ({
              eventId: event.eventId,
              status: 'duplicate' as const,
            })),
          }),
    );
    const sync = makeSync(send, { storage });
    sync.setAccount('user-1');
    const event = doneEvent();
    expect(sync.enqueue(event)).toBe('saved');
    failRemove = true;
    const first = await sync.flush();
    expect(first).toMatchObject({ status: 'idle', pending: 0, saved: false });
    expect(sent).toHaveLength(1);

    failRemove = false;
    const reloaded = makeSync(send, { storage });
    reloaded.setAccount('user-1');
    expect(reloaded.getState().pending).toBe(1);
    await reloaded.flush();
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.events.map((item) => item.eventId)).toEqual([event.eventId]);
    expect(reloaded.getState()).toMatchObject({ pending: 0, saved: true });
  });

  it('armazenamento corrompido não quebra e separa inválido no meio dos válidos', async () => {
    const storage = memoryStorage();
    storage.setItem(syncStorageKey, '{quebrado');
    const { send, sent } = fakeServer();
    const first = makeSync(send, { storage });
    first.setAccount('user-1');
    expect(first.getState().pending).toBe(0);
    expect(first.enqueue(doneEvent())).toBe('saved');
    expect(first.getState().pending).toBe(1);
    expect(persistedEventIds(storage)).toHaveLength(1);

    const valid1 = doneEvent();
    const valid2 = doneEvent();
    const broken = { kind: 'lessonCompleted', eventId: 'bad-1' };
    storage.setItem(
      syncStorageKey,
      JSON.stringify({
        owners: [{ ownerId: 'user-2', events: [valid1, broken, valid2], rejected: [] }],
        guestDone: [],
      }),
    );
    const second = makeSync(send, { storage });
    second.setAccount('user-2');
    expect(second.getState()).toMatchObject({ status: 'pending', pending: 2, rejected: 1 });
    expect(second.rejectedEvents()).toMatchObject([{ eventId: 'bad-1', code: 'INVALID_EVENT' }]);
    const result = await second.flush();
    expect(result).toMatchObject({ status: 'idle', pending: 0, rejected: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.events.map((event) => event.eventId)).toEqual([
      valid1.eventId,
      valid2.eventId,
    ]);
    first.dispose();
  });

  it('avisa o estado honesto: pendente, enviando e parado, com contagem', async () => {
    let releaseResolve!: () => void;
    const release = new Promise<void>((resolve) => {
      releaseResolve = resolve;
    });
    let enteredResolve!: () => void;
    const entered = new Promise<void>((resolve) => {
      enteredResolve = resolve;
    });
    const { send } = fakeServer(async (entry) => {
      enteredResolve();
      await release;
      return json(applied(entry.body.events));
    });
    const sync = makeSync(send);
    const states: SyncState[] = [];
    const unsubscribe = sync.subscribe(() => states.push(sync.getState()));
    sync.setAccount('user-1');
    sync.enqueue(doneEvent());
    expect(sync.getState()).toMatchObject({ status: 'pending', pending: 1, saved: true });
    expect(sync.getState()).toBe(sync.getState());

    const promise = sync.flush();
    await entered;
    expect(sync.getState()).toMatchObject({ status: 'sending', pending: 1 });
    releaseResolve();
    const final = await promise;
    expect(final).toMatchObject({ status: 'idle', pending: 0, rejected: 0 });
    expect(states.some((item) => item.status === 'sending')).toBe(true);
    expect(states.at(-1)).toMatchObject({ status: 'idle', pending: 0 });
    unsubscribe();
    const count = states.length;
    sync.setAccount(null);
    expect(states).toHaveLength(count);
  });

  it('recusa de evento de visitante também fica separada com motivo', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answerEvent());
    guest.recordAnswer(answerEvent());
    const { send } = fakeServer((entry) => {
      if (!entry.body.guest) return json(applied(entry.body.events));
      const [first, second] = entry.body.events;
      return json({
        results: [
          { eventId: first!.eventId, status: 'applied' },
          { eventId: second!.eventId, status: 'rejected', code: 'VALIDATION_FAILED' },
        ],
      });
    });
    const sync = makeSync(send, { storage, guestStore: guest });
    sync.setAccount('user-1');
    const account = doneEvent();
    sync.enqueue(account);
    const result = await sync.flush();
    expect(result).toMatchObject({ status: 'idle', pending: 0, rejected: 1 });
    expect(sync.rejectedEvents()).toMatchObject([{ code: 'VALIDATION_FAILED' }]);
    expect(guest.syncBatches()).toEqual([]);
    expect(persistedEventIds(storage)).toEqual([]);
  });
});

describe('correções da revisão do coordenador', () => {
  it('progresso de visitante fica preso à primeira conta e eventos novos ficam livres', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answerEvent());
    guest.recordAnswer(answerEvent());
    const oldIds = guest
      .syncBatches()
      .flatMap((batch) => batch.events)
      .map((event) => event.eventId);
    const server = fakeServer((entry, call) => {
      if (call === 1) throw new TypeError('resposta perdida depois de gravar');
      return json(applied(entry.body.events));
    });
    const sync = makeSync(server.send, { storage, guestStore: guest });
    sync.setAccount('user-a');
    const lost = await sync.flush();
    expect(lost).toMatchObject({ status: 'failed', pending: 2, failure: 'network' });
    expect(server.sent).toHaveLength(1);
    expect(server.sent[0]!.body.guest).toBe(true);
    expect(server.sent[0]!.body.events.map((event) => event.eventId)).toEqual(oldIds);
    expect(guest.syncBatches()).toEqual([]);
    expect(sync.getState().pending).toBe(2);

    sync.setAccount(null);
    guest.recordAnswer(answerEvent());
    const newId = guest
      .syncBatches()
      .flatMap((batch) => batch.events)
      .map((event) => event.eventId)
      .find((id) => !oldIds.includes(id))!;
    sync.setAccount('user-b');
    const forB = await sync.flush();
    expect(forB).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(2);
    expect(server.sent[1]!.body.guest).toBe(true);
    expect(server.sent[1]!.body.events.map((event) => event.eventId)).toEqual([newId]);

    sync.setAccount('user-a');
    expect(sync.getState().pending).toBe(2);
    const forA = await sync.flush();
    expect(forA).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(3);
    expect(server.sent[2]!.body.events.map((event) => event.eventId)).toEqual(oldIds);
  });

  it('sem gravar a posse do visitante, não envia e mostra falha de armazenamento', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answerEvent());
    const originalSet = storage.setItem.bind(storage);
    let full = false;
    storage.setItem = (key, value) => {
      if (full && key.startsWith(syncEventPrefix)) throw new Error('QuotaExceededError');
      originalSet(key, value);
    };
    const server = fakeServer();
    const sync = makeSync(server.send, { storage, guestStore: guest });
    sync.setAccount('user-1');
    full = true;
    const blocked = await sync.flush();
    expect(server.sent).toHaveLength(0);
    expect(blocked).toMatchObject({
      status: 'failed',
      pending: 1,
      saved: false,
      failure: 'storage',
    });
    expect(guest.syncBatches()[0]!.events).toHaveLength(1);

    const again = await sync.flush();
    expect(server.sent).toHaveLength(0);
    expect(again).toMatchObject({
      status: 'failed',
      pending: 1,
      saved: false,
      failure: 'storage',
    });

    full = false;
    const done = await sync.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0, saved: true });
    expect(server.sent).toHaveLength(1);
    expect(server.sent[0]!.body.guest).toBe(true);
    expect(guest.syncBatches()).toEqual([]);
  });

  it('queda entre copiar e remover não perde nem deixa outra conta pegar o visitante', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answerEvent());
    const eventId = guest.syncBatches()[0]!.events[0]!.eventId;
    const originalSet = storage.setItem.bind(storage);
    let failGuest = false;
    storage.setItem = (key, value) => {
      if (failGuest && key === guestStorageKey) throw new Error('QuotaExceededError');
      originalSet(key, value);
    };
    const server = fakeServer((entry, call) => {
      if (call === 1) throw new TypeError('resposta perdida');
      return json(applied(entry.body.events));
    });
    const sync = makeSync(server.send, { storage, guestStore: guest });
    sync.setAccount('user-a');
    failGuest = true;
    const lost = await sync.flush();
    expect(lost).toMatchObject({ status: 'failed', pending: 1, failure: 'network' });
    expect(server.sent).toHaveLength(1);
    expect(guest.syncBatches()[0]!.events[0]!.eventId).toBe(eventId);

    sync.setAccount('user-b');
    const forB = await sync.flush();
    expect(forB).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(1);

    sync.setAccount('user-a');
    expect(sync.getState().pending).toBe(1);
    const forA = await sync.flush();
    expect(forA).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(2);
    expect(server.sent[1]!.body.events.map((event) => event.eventId)).toEqual([eventId]);
  });

  it('troca de sessão em outra aba pausa com account-changed sem enviar nem perder', async () => {
    const storage = memoryStorage();
    const server = fakeServer();
    const sync = makeSync(server.send, { storage });
    sync.setAccount('user-a');
    const event = doneEvent();
    sync.enqueue(event);
    server.setSession('user-b');
    const blocked = await sync.flush();
    expect(server.sent).toHaveLength(0);
    expect(blocked).toMatchObject({
      status: 'failed',
      pending: 1,
      saved: true,
      failure: 'account-changed',
    });
    expect(blocked.retryAt).toBeNull();
    expect(persistedEventIds(storage)).toEqual([event.eventId]);

    server.setSession('user-a');
    sync.setAccount('user-a');
    await sync.flush();
    expect(server.sent).toHaveLength(1);
    expect(server.sent[0]!.body.events.map((item) => item.eventId)).toEqual([event.eventId]);
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
  });

  it('confirma GET /session antes de cada lote', async () => {
    const server = fakeServer();
    const sync = makeSync(server.send);
    sync.setAccount('user-1');
    for (let index = 0; index < 201; index++) sync.enqueue(doneEvent());
    const done = await sync.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(2);
    expect(server.sessionGets).toHaveLength(2);
  });

  it('voltar online não antecipa Retry-After de 429 nem de 503', async () => {
    for (const [status, code, failure] of [
      [429, 'RATE_LIMITED', 'rate-limit'],
      [503, 'INTERNAL_ERROR', 'server'],
    ] as const) {
      vi.useFakeTimers();
      const online = new EventTarget();
      const server = fakeServer((entry, call) =>
        call === 1
          ? json({ error: { code, message: 'Espere' } }, status, { 'retry-after': '30' })
          : json(applied(entry.body.events)),
      );
      const sync = makeSync(server.send, { autoSync: true, onlineTarget: online });
      sync.setAccount('user-1');
      sync.enqueue(doneEvent());
      const first = await sync.flush();
      expect(first).toMatchObject({ status: 'failed', failure });
      const retryAt = first.retryAt!;
      expect(retryAt).not.toBeNull();

      online.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(1);
      expect(server.sent).toHaveLength(1);
      expect(sync.getState()).toMatchObject({ failure, retryAt });
      await vi.advanceTimersByTimeAsync(29_998);
      expect(server.sent).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(2);
      expect(server.sent).toHaveLength(2);
      sync.dispose();
      vi.useRealTimers();
    }
  });

  it('voltar online antecipa a espera de falha de rede', async () => {
    vi.useFakeTimers();
    const online = new EventTarget();
    const server = fakeServer((entry, call) => {
      if (call === 1) throw new TypeError('rede caiu');
      return json(applied(entry.body.events));
    });
    const sync = makeSync(server.send, { autoSync: true, onlineTarget: online });
    sync.setAccount('user-1');
    sync.enqueue(doneEvent());
    const first = await sync.flush();
    expect(first).toMatchObject({ status: 'failed', failure: 'network' });
    expect(server.sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);
    online.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1);
    expect(server.sent).toHaveLength(2);
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
  });

  it('tempo limite vale até o fim do corpo e libera a trava', async () => {
    let hang = true;
    const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'GET' && url.endsWith('/session')) {
        return json({ user: sessionUser('user-1') });
      }
      const body = syncRequestSchema.parse(JSON.parse(String(init?.body ?? '{}')));
      if (hang) {
        return {
          status: 200,
          ok: true,
          headers: new Headers(),
          json: () => new Promise<unknown>(() => {}),
        } as unknown as Response;
      }
      return json(applied(body.events));
    }) as typeof fetch;
    const sync = makeSync(send, { requestTimeoutMs: 25 });
    sync.setAccount('user-1');
    sync.enqueue(doneEvent());
    const result = await Promise.race([
      sync.flush(),
      new Promise<'hung'>((resolve) => setTimeout(() => resolve('hung'), 250)),
    ]);
    expect(result).not.toBe('hung');
    expect(result).toMatchObject({ status: 'failed', pending: 1, failure: 'network' });
    hang = false;
    const done = await sync.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0 });
    expect(sync.getState().pending).toBe(0);
  });
});

describe('correções da revisão independente', () => {
  it('incluir evento em uma aba não apaga o evento que outra gravou no meio', async () => {
    const storage = memoryStorage();
    const server = fakeServer();
    const tab1 = makeSync(server.send, { storage });
    const tab2 = makeSync(server.send, { storage });
    tab1.setAccount('user-1');
    tab2.setAccount('user-1');
    const first = doneEvent();
    const second = doneEvent();
    const originalSet = storage.setItem.bind(storage);
    let armed = true;
    let secondResult: string | undefined;
    storage.setItem = (key, value) => {
      if (armed) {
        armed = false;
        secondResult = tab2.enqueue(second);
      }
      originalSet(key, value);
    };
    expect(tab1.enqueue(first)).toBe('saved');
    expect(secondResult).toBe('saved');
    storage.setItem = originalSet;

    const reader = makeSync(server.send, { storage });
    reader.setAccount('user-1');
    expect(reader.getState().pending).toBe(2);
    const final = await reader.flush();
    expect(final).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(1);
    expect(server.sent[0]!.body.events.map((event) => event.eventId).sort()).toEqual(
      [first.eventId, second.eventId].sort(),
    );
  });

  it('confirmar evento em uma aba não apaga o evento que outra gravou no meio', async () => {
    const storage = memoryStorage();
    const server = fakeServer();
    const tab1 = makeSync(server.send, { storage });
    const tab2 = makeSync(server.send, { storage });
    tab1.setAccount('user-1');
    tab2.setAccount('user-1');
    const first = doneEvent();
    const second = doneEvent();
    tab1.enqueue(first);
    const originalSet = storage.setItem.bind(storage);
    const originalRemove = storage.removeItem.bind(storage);
    let armed = true;
    let secondResult: string | undefined;
    const trigger = () => {
      if (!armed) return;
      armed = false;
      secondResult = tab2.enqueue(second);
    };
    storage.setItem = (key, value) => {
      trigger();
      originalSet(key, value);
    };
    storage.removeItem = (key) => {
      trigger();
      originalRemove(key);
    };
    const done = await tab1.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0 });
    expect(secondResult).toBe('saved');
    storage.setItem = originalSet;
    storage.removeItem = originalRemove;

    const reader = makeSync(server.send, { storage });
    reader.setAccount('user-1');
    expect(reader.getState().pending).toBe(0);
    await reader.flush();
    expect(
      server.sent.flatMap((entry) => entry.body.events.map((event) => event.eventId)).sort(),
    ).toEqual([first.eventId, second.eventId].sort());
  });

  it('sem Web Locks e sem conseguir reservar não envia e tenta depois', async () => {
    const storage = memoryStorage();
    const server = fakeServer(async (entry) => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return json(applied(entry.body.events));
    });
    const tab1 = makeSync(server.send, { storage, locks: null, lockSettleMs: 0, lockPollMs: 0 });
    tab1.setAccount('user-1');
    tab1.enqueue(doneEvent());
    const tab2 = makeSync(server.send, { storage, locks: null, lockSettleMs: 0, lockPollMs: 0 });
    tab2.setAccount('user-1');
    const originalSet = storage.setItem.bind(storage);
    let blocked = true;
    storage.setItem = (key, value) => {
      if (blocked && key.startsWith('fluengo.sync.lock.')) {
        throw new Error('QuotaExceededError');
      }
      originalSet(key, value);
    };
    const [s1, s2] = await Promise.all([tab1.flush(), tab2.flush()]);
    expect(server.sent).toHaveLength(0);
    expect(s1).toMatchObject({ status: 'failed', pending: 1, failure: 'storage' });
    expect(s2).toMatchObject({ status: 'failed', pending: 1, failure: 'storage' });
    blocked = false;
    const done = await tab1.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(1);
  });

  it('dados do formato antigo migram em duas abas sem duplicar', async () => {
    const storage = memoryStorage();
    const first = doneEvent();
    const second = doneEvent();
    storage.setItem(
      syncStorageKey,
      JSON.stringify({
        owners: [
          {
            ownerId: 'user-1',
            events: [first, second],
            guestEvents: [],
            rejected: [],
          },
        ],
        guestClaims: [],
        guestDone: [],
        confirmed: [],
      }),
    );
    const server = fakeServer();
    const locks = testLocks();
    const tab1 = makeSync(server.send, { storage, locks });
    const tab2 = makeSync(server.send, { storage, locks });
    tab1.setAccount('user-1');
    tab2.setAccount('user-1');
    const results = await Promise.all([tab1.flush(), tab2.flush()]);
    expect(results[0]).toMatchObject({ status: 'idle', pending: 0 });
    expect(results[1]).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(1);
    expect(server.sent[0]!.body.events.map((event) => event.eventId)).toEqual([
      first.eventId,
      second.eventId,
    ]);
    expect(storage.getItem(syncStorageKey)).toBeNull();
  });

  it('prazo de uma conta não bloqueia o envio de outra', async () => {
    const storage = memoryStorage();
    const current = Date.now();
    const eventA = doneEvent();
    const eventB = doneEvent();
    const server = fakeServer((entry, call) =>
      call === 1
        ? json({ error: { code: 'RATE_LIMITED', message: 'Espere' } }, 429, {
            'retry-after': '30',
          })
        : json(applied(entry.body.events)),
    );
    const now = () => current;
    const a = makeSync(server.send, { storage, autoSync: false, now });
    a.setAccount('user-a');
    a.enqueue(eventA);
    await a.flush();
    const b = makeSync(server.send, { storage, autoSync: false, now });
    b.setAccount('user-b');
    b.enqueue(eventB);
    const done = await b.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(2);
    expect(server.sent[1]!.body.events.map((event) => event.eventId)).toEqual([eventB.eventId]);
  });

  it('flush, nova instância e aba que esperava a trava respeitam Retry-After compartilhado', async () => {
    const storage = memoryStorage();
    let current = Date.now();
    const now = () => current;
    const event = doneEvent();
    const server = fakeServer((entry, call) =>
      call === 1
        ? json({ error: { code: 'RATE_LIMITED', message: 'Espere' } }, 429, {
            'retry-after': '30',
          })
        : json(applied(entry.body.events)),
    );
    const tab1 = makeSync(server.send, { storage, autoSync: false, now });
    tab1.setAccount('user-1');
    tab1.enqueue(event);
    const first = await tab1.flush();
    expect(first).toMatchObject({ status: 'failed', failure: 'rate-limit', pending: 1 });
    const retryAt = first.retryAt!;
    expect(retryAt).not.toBeNull();
    expect(server.sent).toHaveLength(1);

    const again = await tab1.flush();
    expect(again).toMatchObject({ status: 'failed', failure: 'rate-limit', pending: 1, retryAt });
    expect(server.sent).toHaveLength(1);

    const tab2 = makeSync(server.send, { storage, autoSync: false, now });
    tab2.setAccount('user-1');
    expect(tab2.getState()).toMatchObject({
      status: 'failed',
      failure: 'rate-limit',
      pending: 1,
      retryAt,
    });
    const secondTab = await tab2.flush();
    expect(secondTab).toMatchObject({
      status: 'failed',
      failure: 'rate-limit',
      pending: 1,
      retryAt,
    });
    expect(server.sent).toHaveLength(1);

    current += 30_000;
    const due = await tab2.flush();
    expect(due).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(2);
    expect(server.sent[1]!.body.events.map((item) => item.eventId)).toEqual([event.eventId]);
  });

  it('aba que esperava a trava também respeita o Retry-After gravado pela outra', async () => {
    const storage = memoryStorage();
    let current = Date.now();
    const now = () => current;
    const locks = testLocks();
    const event = doneEvent();
    const server = fakeServer((entry, call) =>
      call === 1
        ? json({ error: { code: 'RATE_LIMITED', message: 'Espere' } }, 429, {
            'retry-after': '30',
          })
        : json(applied(entry.body.events)),
    );
    const tab1 = makeSync(server.send, { storage, autoSync: false, now, locks });
    const tab2 = makeSync(server.send, { storage, autoSync: false, now, locks });
    tab1.setAccount('user-1');
    tab2.setAccount('user-1');
    tab1.enqueue(event);
    const p1 = tab1.flush();
    const p2 = tab2.flush();
    const [s1, s2] = await Promise.all([p1, p2]);
    expect(s1).toMatchObject({ status: 'failed', failure: 'rate-limit', pending: 1 });
    expect(s2).toMatchObject({ status: 'failed', failure: 'rate-limit', pending: 1 });
    expect(server.sent).toHaveLength(1);

    current += 30_000;
    const done = await tab2.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(2);
  });

  it('prazo compartilhado corrompido ou absurdo não trava o envio', async () => {
    const storage = memoryStorage();
    const current = Date.now();
    const now = () => current;
    const server = fakeServer((entry, call) =>
      call === 1
        ? json({ error: { code: 'RATE_LIMITED', message: 'Espere' } }, 429, {
            'retry-after': '30',
          })
        : json(applied(entry.body.events)),
    );
    const first = makeSync(server.send, { storage, autoSync: false, now });
    first.setAccount('user-1');
    first.enqueue(doneEvent());
    await first.flush();
    const retryKeys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith('fluengo.sync.retry.')) retryKeys.push(key);
    }
    expect(retryKeys.length).toBeGreaterThan(0);
    for (const key of retryKeys) {
      storage.setItem(
        key,
        JSON.stringify({ until: current + 10_000_000_000_000, failure: 'rate-limit', attempts: 1 }),
      );
    }
    const second = makeSync(server.send, { storage, autoSync: false, now });
    second.setAccount('user-1');
    const done = await second.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0 });
    expect(server.sent).toHaveLength(2);
  });

  it('confere a sessão depois da migração e imediatamente antes do POST', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answerEvent());
    const order: string[] = [];
    const originalSet = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      order.push(`write:${key}`);
      originalSet(key, value);
    };
    const server = fakeServer();
    const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'GET' && url.endsWith('/session')) order.push('session');
      else order.push('post');
      return server.send(input, init);
    }) as typeof fetch;
    server.setSession('user-1');
    const sync = makeSync(send, { storage, guestStore: guest });
    sync.setAccount('user-1');
    order.length = 0;
    const done = await sync.flush();
    expect(done).toMatchObject({ status: 'idle', pending: 0 });
    const lastSession = order.lastIndexOf('session');
    const post = order.indexOf('post');
    const lastWrite = order.findLastIndex((item) => item.startsWith('write:'));
    expect(lastWrite).toBeGreaterThanOrEqual(0);
    expect(lastWrite).toBeLessThan(lastSession);
    expect(lastSession).toBeLessThan(post);
    expect(order.slice(lastSession + 1, post)).toEqual([]);
  });
});

async function twoTabs(useWebLocks: boolean) {
  const storage = memoryStorage();
  const guest1: GuestStore = createGuestStore(storage);
  const guest2: GuestStore = createGuestStore(storage);
  let releaseResolve!: () => void;
  const release = new Promise<void>((resolve) => {
    releaseResolve = resolve;
  });
  let enteredResolve!: () => void;
  const entered = new Promise<void>((resolve) => {
    enteredResolve = resolve;
  });
  let calls = 0;
  let active = 0;
  let maxActive = 0;
  const bodies: SyncEvent[][] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'GET' && url.endsWith('/session')) {
      return json({ user: sessionUser('user-1') });
    }
    calls += 1;
    active += 1;
    maxActive = Math.max(maxActive, active);
    const body = syncRequestSchema.parse(JSON.parse(String(init?.body ?? '{}')));
    bodies.push(body.events);
    enteredResolve();
    await release;
    active -= 1;
    return json(applied(body.events));
  }) as typeof fetch;

  let lockCalls = 0;
  const lockNames: string[] = [];
  const sharedLocks: SyncLocks | undefined = useWebLocks
    ? (() => {
        let tail: Promise<void> = Promise.resolve();
        return {
          request<T>(name: string, callback: () => Promise<T>): Promise<T> {
            lockCalls += 1;
            lockNames.push(name);
            const run = tail.then(callback);
            tail = run.then(
              () => undefined,
              () => undefined,
            );
            return run;
          },
        };
      })()
    : undefined;

  const baseOptions = {
    storage,
    send,
    autoSync: false,
    lockSettleMs: 1,
    lockPollMs: 1,
  } as const;
  const lockOption = sharedLocks ? { locks: sharedLocks } : { locks: null };
  const tab1 = track(
    createSync({
      ...baseOptions,
      ...lockOption,
      guestStore: guest1,
    }),
  );
  const tab2 = track(
    createSync({
      ...baseOptions,
      ...lockOption,
      guestStore: guest2,
    }),
  );
  tab1.setAccount('user-1');
  tab2.setAccount('user-1');
  const first = doneEvent();
  const second = doneEvent();
  tab1.enqueue(first);
  tab2.enqueue(second);

  const p1 = tab1.flush();
  const p2 = tab2.flush();
  await entered;
  await new Promise((resolve) => setTimeout(resolve, 25));
  expect(calls).toBe(1);
  expect(maxActive).toBe(1);
  releaseResolve();
  await Promise.all([p1, p2]);
  expect(calls).toBe(1);
  expect(maxActive).toBe(1);
  expect(bodies[0]!.map((event) => event.eventId)).toEqual([first.eventId, second.eventId]);
  expect(tab1.getState()).toMatchObject({ status: 'idle', pending: 0 });
  expect(tab2.getState()).toMatchObject({ status: 'idle', pending: 0 });
  if (useWebLocks) {
    expect(lockCalls).toBeGreaterThanOrEqual(2);
    expect(lockNames.every((name) => name === 'fluengo.progress-sync')).toBe(true);
  } else {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith('fluengo.sync.lock.')) keys.push(key);
    }
    expect(keys).toEqual([]);
  }
}

describe('duas abas abertas', () => {
  it('serializa com Web Locks quando existe', async () => {
    await twoTabs(true);
  });

  it('serializa com a reserva no armazenamento quando não há Web Locks', async () => {
    await twoTabs(false);
  });
});
