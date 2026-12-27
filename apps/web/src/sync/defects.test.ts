// Cada teste reproduz um defeito dos pareceres do PR 30, no ponto exato apontado.
import { syncRequestSchema, type SyncEvent } from '@fluengo/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGuestStore } from '../storage/guest.ts';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSync, type Sync, type SyncOptions } from './index.ts';
import type { SyncLocks } from './lock.ts';

const guestKey = 'fluengo.guest.v1.';

const answer = {
  lessonId: lesson.id,
  lessonVersion: version,
  stepId: 's04',
  answer: { type: 'choose' as const, optionId: 'a' },
};

const doneEvent = (): SyncEvent => ({
  kind: 'lessonCompleted',
  eventId: crypto.randomUUID(),
  lessonId: lesson.id,
  lessonVersion: version,
  occurredAt: new Date().toISOString(),
});

const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, ...(headers ? { headers } : {}) });

const user = (id: string) => json({ user: { id, email: 'sync@example.com', role: 'user' } });
const unauthenticated = () => json({ error: { code: 'UNAUTHENTICATED', message: 'Entre' } }, 401);
const rateLimited = () =>
  json({ error: { code: 'RATE_LIMITED', message: 'Espere' } }, 429, { 'retry-after': '30' });

type Body = ReturnType<typeof syncRequestSchema.parse>;
const applied = (body: Body) =>
  json({ results: body.events.map((e) => ({ eventId: e.eventId, status: 'applied' })) });

function server(post: (body: Body, call: number) => Response = applied, session?: () => Response) {
  const state = { userId: 'user-a' };
  const posts: Body[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) return session ? session() : user(state.userId);
    const body = syncRequestSchema.parse(JSON.parse(String(init?.body)));
    posts.push(body);
    // Teto: um reenvio sem fim só usa microtarefas e o tempo limite do teste não dispararia.
    if (posts.length > 5) return unauthenticated();
    return post(body, posts.length);
  }) as typeof fetch;
  const ids = () => posts.flatMap((body) => body.events.map((event) => event.eventId));
  return { send, posts, state, ids };
}

/** Trava que serializa as tarefas inteiras; `lagMs` atrasa só a entrega do resultado. */
function sharedLock() {
  let tail: Promise<unknown> = Promise.resolve();
  return (lagMs = 0): SyncLocks => ({
    request<T>(_name: string, callback: () => Promise<T>): Promise<T> {
      const run = tail.then(callback);
      tail = run.catch(() => undefined);
      return run.then(async (result) => {
        if (lagMs) await new Promise((resolve) => setTimeout(resolve, lagMs));
        return result;
      });
    },
  });
}

const created: Sync[] = [];
afterEach(() => {
  for (const sync of created.splice(0)) sync.dispose();
  vi.useRealTimers();
});

function make(options: SyncOptions): Sync {
  const sync = createSync({ locks: sharedLock()(), autoSync: false, ...options });
  created.push(sync);
  return sync;
}

/** A resposta do visitante fica só na memória: o registro dele não cabe mais no aparelho. */
function memoryOnlyAnswer() {
  const storage = memoryStorage();
  const guest = createGuestStore(storage);
  const setItem = storage.setItem;
  storage.setItem = (key, value) => {
    if (key.startsWith(guestKey)) throw new Error('QuotaExceededError');
    setItem(key, value);
  };
  guest.recordAnswer(answer);
  const eventId = guest.syncBatches()[0]!.events[0]!.eventId;
  return { storage, guest, eventId };
}

describe('1: visitante só em memória não chega a duas contas nem é reenviado', () => {
  it('envia uma vez depois de applied', async () => {
    const { storage, guest, eventId } = memoryOnlyAnswer();
    const api = server((body, call) => (call < 3 ? applied(body) : unauthenticated()));
    const sync = make({ storage, guestStore: guest, send: api.send });
    sync.setAccount('user-a');
    await sync.flush();
    expect(api.ids()).toEqual([eventId]);
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
    expect(guest.syncBatches()).toEqual([]);
  });

  it('401 depois do primeiro applied e entrada em outra conta não reoferece o evento', async () => {
    const { storage, guest, eventId } = memoryOnlyAnswer();
    let applies = 0;
    const api = server(
      (body) => {
        applies += 1;
        return applied(body);
      },
      () =>
        applies === 1 && api.state.userId === 'user-a' ? unauthenticated() : user(api.state.userId),
    );
    const sync = make({ storage, guestStore: guest, send: api.send });
    sync.setAccount('user-a');
    await sync.flush();
    sync.setAccount(null);
    api.state.userId = 'user-b';
    sync.setAccount('user-b');
    await sync.flush();
    expect(api.ids()).toEqual([eventId]);
  });

  it('resposta perdida: outra conta não pega, nem em outra aba', async () => {
    const { storage, guest, eventId } = memoryOnlyAnswer();
    const api = server((body, call) => {
      if (call === 1) throw new TypeError('resposta perdida');
      return applied(body);
    });
    const first = make({ storage, guestStore: guest, send: api.send });
    first.setAccount('user-a');
    await first.flush();
    api.state.userId = 'user-b';
    const other = make({ storage, guestStore: createGuestStore(storage), send: api.send });
    other.setAccount('user-b');
    await other.flush();
    first.setAccount('user-b');
    await first.flush();
    expect(api.ids()).toEqual([eventId]);
  });
});

describe('2: o envio não regrava o registro do visitante a partir de leitura antiga', () => {
  it('a resposta que outra aba salva no meio do envio não some', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    const otherTab = createGuestStore(storage);
    guest.recordAnswer(answer);
    const api = server();
    const sync = make({ storage, guestStore: guest, send: api.send });
    sync.setAccount('user-a');

    const setItem = storage.setItem;
    let injected = false;
    const inject = () => {
      if (injected) return;
      injected = true;
      otherTab.recordAnswer(answer);
      expect(otherTab.saved()).toBe(true);
    };
    storage.setItem = (key, value) => {
      if (key.startsWith(guestKey)) inject();
      setItem(key, value);
    };
    await sync.flush();
    // Se o envio não grava o registro do visitante, a outra aba salva logo depois.
    inject();
    await sync.flush();
    expect(new Set(api.ids()).size).toBe(2);
    expect(api.ids()).toHaveLength(2);
  });
});

describe('3: Retry-After é decidido dentro da trava', () => {
  it('a aba que esperava a trava não envia antes de o prazo ser gravado', async () => {
    const storage = memoryStorage();
    const api = server(rateLimited);
    const lock = sharedLock();
    const tab1 = make({ storage, send: api.send, locks: lock(5) });
    const tab2 = make({ storage, send: api.send, locks: lock(5) });
    tab1.setAccount('user-a');
    tab2.setAccount('user-a');
    tab1.enqueue(doneEvent());
    const [first, second] = await Promise.all([tab1.flush(), tab2.flush()]);
    expect(api.posts).toHaveLength(1);
    expect(second.retryAt).toBe(first.retryAt);
  });

  it('uma limpeza tardia não apaga o prazo que outra aba gravou', async () => {
    const storage = memoryStorage();
    const lock = sharedLock();
    let tab2Flush: Promise<unknown> | undefined;
    const api = server((body, call) => {
      if (call > 1) return rateLimited();
      tab2.enqueue(doneEvent());
      tab2Flush = tab2.flush();
      return applied(body);
    });
    const tab1 = make({ storage, send: api.send, locks: lock(20) });
    const tab2 = make({ storage, send: api.send, locks: lock(0) });
    tab1.setAccount('user-a');
    tab2.setAccount('user-a');
    tab1.enqueue(doneEvent());
    await tab1.flush();
    await tab2Flush;
    expect(api.posts).toHaveLength(2);
    const tab3 = make({ storage, send: api.send, locks: lock(0) });
    tab3.setAccount('user-a');
    expect((await tab3.flush()).failure).toBe('rate-limit');
    expect(api.posts).toHaveLength(2);
  });
});

describe('4: falha de armazenamento volta a tentar sozinha', () => {
  it('com espera crescente, depois que o espaço é liberado', async () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answer);
    const setItem = storage.setItem;
    let full = true;
    storage.setItem = (key, value) => {
      if (full && key.startsWith('fluengo.sync.')) throw new Error('QuotaExceededError');
      setItem(key, value);
    };
    const api = server();
    const sync = make({ storage, guestStore: guest, send: api.send, autoSync: true });
    sync.setAccount('user-a');
    const first = await sync.flush();
    expect(first).toMatchObject({ failure: 'storage', retryAt: Date.now() + 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sync.getState().retryAt).toBe(Date.now() + 2000);
    full = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.posts).toHaveLength(1);
    expect(sync.getState()).toMatchObject({ status: 'idle', pending: 0 });
  });
});

describe('5: entre o GET da sessão e o POST só há o envio', () => {
  it('nenhum assinante nem acesso ao armazenamento', async () => {
    const storage = memoryStorage();
    const log: string[] = [];
    for (const name of ['getItem', 'setItem', 'removeItem', 'key'] as const) {
      const original = storage[name] as (...args: unknown[]) => unknown;
      (storage as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
        log.push(name);
        return original(...args);
      };
    }
    const api = server();
    const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
      log.push(String(input).endsWith('/session') ? 'session' : 'post');
      return api.send(input, init);
    }) as typeof fetch;
    const sync = make({ storage, send });
    sync.subscribe(() => log.push('listener'));
    sync.setAccount('user-a');
    sync.enqueue(doneEvent());
    await sync.flush();
    const post = log.indexOf('post');
    expect(log.slice(log.lastIndexOf('session', post) + 1, post)).toEqual([]);
  });
});
