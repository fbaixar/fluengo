import { syncRequestSchema, type SyncEvent, type SyncResponse } from '@fluengo/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGuestStore, type GuestStore } from '../storage/guest.ts';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSync, type Sync, type SyncOptions, type SyncState } from './index.ts';
import type { SyncLocks } from './lock.ts';
import { guestStorageKey } from './guest-ack.ts';
import { syncStorageKey } from './storage.ts';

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

function fakeServer(handler?: (sent: Sent, call: number) => Response | Promise<Response>) {
  const sent: Sent[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = syncRequestSchema.parse(JSON.parse(String(init?.body ?? '{}')));
    const entry: Sent = { url: String(input), body };
    sent.push(entry);
    if (handler) return handler(entry, sent.length);
    return json(applied(body.events));
  }) as typeof fetch;
  return { send, sent };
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
    const saved = JSON.parse(storage.getItem(syncStorageKey)!) as {
      owners: { events: SyncEvent[] }[];
    };
    expect(saved.owners[0]!.events.map((event) => event.eventId)).toEqual([events[1]!.eventId]);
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
    const saved = JSON.parse(storage.getItem(syncStorageKey)!) as {
      owners: { events: SyncEvent[] }[];
    };
    expect(saved.owners[0]!.events.map((event) => event.eventId)).toEqual([events[200]!.eventId]);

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
    expect(storage.getItem(syncStorageKey)).toContain(event.eventId);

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
    const saved = JSON.parse(storage.getItem(syncStorageKey)!) as {
      owners: { ownerId: string; events: SyncEvent[] }[];
    };
    expect(saved.owners.every((queue) => queue.events.length === 0)).toBe(true);
  });

  it('aborta o envio em andamento ao trocar de conta sem subir o evento para outra', async () => {
    let startedResolve!: () => void;
    const started = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });
    let aborted = false;
    const a = doneEvent();
    const b = doneEvent();
    const sent: Sent[] = [];
    const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const body = syncRequestSchema.parse(JSON.parse(String(init?.body ?? '{}')));
      sent.push({ url: String(input), body });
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
      if (full && key === syncStorageKey) throw new Error('QuotaExceededError');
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

  it('se a confirmação não couber no armazenamento, reenviar depois usa o mesmo eventId', async () => {
    const storage = memoryStorage();
    const originalSet = storage.setItem.bind(storage);
    let full = false;
    storage.setItem = (key, value) => {
      if (full && key === syncStorageKey) throw new Error('QuotaExceededError');
      originalSet(key, value);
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
    full = true;
    const first = await sync.flush();
    expect(first).toMatchObject({ status: 'idle', pending: 0, saved: false });
    expect(sent).toHaveLength(1);

    full = false;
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
    expect(() => JSON.parse(storage.getItem(syncStorageKey)!)).not.toThrow();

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
    expect(
      JSON.parse(storage.getItem(syncStorageKey)!) as {
        owners: { events: SyncEvent[] }[];
      },
    ).toMatchObject({ owners: [{ events: [] }] });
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
  const send = (async (_input: RequestInfo | URL, init?: RequestInit) => {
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
