// Posse do visitante e gravações entre abas, pelas interfaces públicas: falha em cada gravação e
// outra aba gravando entre cada acesso ao armazenamento, uma vez por execução.
import { syncRequestSchema } from '@fluengo/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { createGuestStore, type GuestStore } from '../storage/guest.ts';
import { lesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { createSync, type Sync, type SyncOptions } from './index.ts';
import type { SyncLocks } from './lock.ts';

const answer = {
  lessonId: lesson.id,
  lessonVersion: version,
  stepId: 's04',
  answer: { type: 'choose' as const, optionId: 'a' },
};
const units = [{ id: lesson.unitId, course: 'en' as const, lessons: [lesson.id] }];
const completion = { course: 'en' as const, lessonId: lesson.id, lessonVersion: version, units };

function server() {
  const state = { userId: 'user-a' };
  const posts: { userId: string; ids: string[] }[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) {
      return Response.json({
        user: { id: state.userId, email: 'sync@example.com', role: 'user' },
      });
    }
    const body = syncRequestSchema.parse(JSON.parse(String(init?.body)));
    posts.push({ userId: state.userId, ids: body.events.map((e) => e.eventId) });
    return Response.json({
      results: body.events.map((e) => ({ eventId: e.eventId, status: 'applied' })),
    });
  }) as typeof fetch;
  /** Contas que receberam o evento, com repetição. */
  const receivers = (id: string) => posts.filter((p) => p.ids.includes(id)).map((p) => p.userId);
  return { send, posts, state, receivers };
}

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

const created: Sync[] = [];
afterEach(() => {
  for (const sync of created.splice(0)) sync.dispose();
});

function make(options: SyncOptions): Sync {
  const sync = createSync({ locks: sharedLock(), autoSync: false, ...options });
  created.push(sync);
  return sync;
}

const ids = (guest: GuestStore) =>
  guest.syncBatches().flatMap((batch) => batch.events.map((event) => event.eventId));

/** Armazenamento com um gancho antes de cada acesso; o gancho pode lançar ou agir por outra aba. */
function hooked() {
  const storage = memoryStorage();
  const hook: { before?: (op: 'read' | 'write', key: string) => void } = {};
  const { getItem, setItem, removeItem, key } = storage;
  storage.getItem = (name) => {
    hook.before?.('read', name);
    return getItem(name);
  };
  storage.key = (index) => {
    hook.before?.('read', '');
    return key(index);
  };
  storage.setItem = (name, value) => {
    hook.before?.('write', name);
    setItem(name, value);
  };
  storage.removeItem = (name) => {
    hook.before?.('write', name);
    removeItem(name);
  };
  return { storage, hook };
}

const quota = () => {
  throw new Error('QuotaExceededError');
};

async function signIn(sync: Sync, api: ReturnType<typeof server>, userId: string) {
  api.state.userId = userId;
  sync.setAccount(userId);
  await sync.flush();
}

describe('falta de espaço em cada gravação, do login em A até o fim', () => {
  it.each([
    ['só aquela gravação falha', false],
    ['o aparelho fica cheio dali em diante', true],
  ])('%s: cada evento chega a uma conta e o conjunto inicial não se divide', async (_, stays) => {
    for (let failAt = 1; ; failAt++) {
      const { storage, hook } = hooked();
      const guest = createGuestStore(storage);
      guest.recordAnswer(answer);
      guest.recordAnswer(answer);
      guest.completeLesson(completion);
      const initial = ids(guest);
      const api = server();
      const sync = make({ storage, guestStore: guest, send: api.send });

      let writes = 0;
      hook.before = (op) => {
        if (op !== 'write') return;
        writes += 1;
        if (writes === failAt || (stays && writes > failAt)) quota();
      };

      await signIn(sync, api, 'user-a');
      sync.setAccount(null);
      guest.recordAnswer(answer);
      const later = ids(guest).filter((id) => !initial.includes(id));
      // Quem saiu libera espaço antes de a outra pessoa entrar.
      const reached = writes >= failAt;
      if (stays) delete hook.before;
      await signIn(sync, api, 'user-b');
      await signIn(sync, api, 'user-a');
      delete hook.before;
      await signIn(sync, api, 'user-a');
      await signIn(sync, api, 'user-b');

      const where = `gravação ${failAt}`;
      const owners = new Set(initial.flatMap(api.receivers));
      expect(owners.size, `${where}: conjunto inicial dividido`).toBe(1);
      for (const id of [...initial, ...later]) {
        const received = api.receivers(id);
        expect(received.length, `${where}: evento não chegou`).toBeGreaterThan(0);
        expect(new Set(received).size, `${where}: evento em duas contas`).toBe(1);
      }
      if (!reached) break;
    }
  });
});

describe('outra aba grava uma resposta entre cada acesso desta', () => {
  it('nada some e nada é enviado duas vezes', async () => {
    for (let at = 1; ; at++) {
      const { storage, hook } = hooked();
      const guest = createGuestStore(storage);
      const otherTab = createGuestStore(storage);
      guest.recordAnswer(answer);
      const api = server();
      const sync = make({ storage, guestStore: guest, send: api.send });

      let accesses = 0;
      const injected: string[] = [];
      let busy = false;
      hook.before = () => {
        if (busy || ++accesses !== at) return;
        busy = true;
        const before = ids(otherTab);
        otherTab.recordAnswer(answer);
        expect(otherTab.saved()).toBe(true);
        injected.push(...ids(otherTab).filter((id) => !before.includes(id)));
        busy = false;
      };

      guest.recordAnswer(answer);
      guest.completeLesson(completion);
      const own = ids(guest).filter((id) => !injected.includes(id));
      await signIn(sync, api, 'user-a');
      delete hook.before;
      await signIn(sync, api, 'user-a');

      for (const id of [...own, ...injected]) {
        expect(api.receivers(id), `acesso ${at}`).toEqual(['user-a']);
      }
      expect(sync.getState(), `acesso ${at}`).toMatchObject({ status: 'idle', pending: 0 });
      if (injected.length === 0) break;
    }
  });

  it('a gravação que tinha falhado e volta não apaga a resposta da outra aba', async () => {
    const { storage, hook } = hooked();
    const guest = createGuestStore(storage);
    const otherTab = createGuestStore(storage);
    hook.before = (op, key) => {
      if (op === 'write' && key.startsWith('fluengo.guest.')) quota();
    };
    guest.recordAnswer(answer);
    const api = server();
    const sync = make({ storage, guestStore: guest, send: api.send });
    sync.setAccount('user-a');

    let injected: string[] | undefined;
    hook.before = (op, key) => {
      if (op !== 'write' || !key.startsWith('fluengo.guest.') || injected) return;
      injected = [];
      const before = ids(otherTab);
      otherTab.recordAnswer(answer);
      expect(otherTab.saved()).toBe(true);
      injected = ids(otherTab).filter((id) => !before.includes(id));
    };
    await sync.flush();
    delete hook.before;
    await sync.flush();
    expect(injected).toHaveLength(1);
    expect(api.receivers(injected![0]!)).toEqual(['user-a']);
  });
});

describe('posse do visitante', () => {
  it('falta de espaço no meio da posse não divide o progresso entre duas contas', async () => {
    const { storage, hook } = hooked();
    const guest = createGuestStore(storage);
    for (let i = 0; i < 3; i++) guest.recordAnswer(answer);
    const initial = ids(guest);
    const api = server();
    const sync = make({ storage, guestStore: guest, send: api.send });
    let copies = 0;
    hook.before = (op, key) => {
      if (op === 'write' && key.startsWith('fluengo.sync.event.') && ++copies === 2) quota();
    };
    await signIn(sync, api, 'user-a');
    delete hook.before;
    await signIn(sync, api, 'user-b');
    await signIn(sync, api, 'user-a');
    expect(new Set(initial.flatMap(api.receivers)).size).toBe(1);
    for (const id of initial) expect(api.receivers(id)).toHaveLength(1);
  });

  it('depois de tudo resolvido não sobra chave de posse nem de evento', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answer);
    guest.completeLesson(completion);
    const xp = guest.xp();
    const api = server();
    const sync = make({ storage, guestStore: guest, send: api.send });
    await signIn(sync, api, 'user-a');
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)!);
    expect(keys.filter((key) => key.startsWith('fluengo.sync.'))).toEqual([]);
    expect(guest.syncBatches()).toEqual([]);
    const reopened = createGuestStore(storage);
    expect(reopened.xp()).toBe(xp);
    expect(reopened.completedLessonIds()).toEqual([lesson.id]);
  });
});

describe('armazenamento ausente, ilegível ou corrompido', () => {
  it('sem armazenamento o visitante fica só na memória e nada é enviado', async () => {
    const guest = createGuestStore(undefined);
    guest.recordAnswer(answer);
    expect(guest.saved()).toBe(false);
    const api = server();
    const sync = make({ guestStore: guest, send: api.send });
    await signIn(sync, api, 'user-a');
    expect(api.posts).toEqual([]);
    expect(sync.getState()).toMatchObject({ failure: 'storage', pending: 1, saved: false });
    expect(ids(guest)).toHaveLength(1);
  });

  it('sem conseguir ler a posse não envia o visitante e tenta depois', async () => {
    const { storage, hook } = hooked();
    const guest = createGuestStore(storage);
    guest.recordAnswer(answer);
    const api = server();
    const sync = make({ storage, guestStore: guest, send: api.send });
    await signIn(sync, api, 'user-a');
    api.posts.length = 0;
    guest.recordAnswer(answer);
    hook.before = (op, key) => {
      if (op === 'read' && !key.startsWith('fluengo.guest.')) throw new Error('SecurityError');
    };
    await signIn(sync, api, 'user-a');
    expect(api.posts).toEqual([]);
    expect(sync.getState()).toMatchObject({ failure: 'storage' });
    delete hook.before;
    await signIn(sync, api, 'user-a');
    expect(api.posts).toHaveLength(1);
  });

  it('um valor corrompido não leva os outros', async () => {
    const storage = memoryStorage();
    const guest = createGuestStore(storage);
    guest.setCourse('en');
    guest.recordAnswer(answer);
    guest.completeLesson(completion);
    for (const key of [
      'fluengo.guest.v1.event.estragado',
      'fluengo.guest.v1.session.estragada',
      'fluengo.sync.claim.v1.estragada',
    ]) {
      storage.setItem(key, '{quebrado');
    }
    const reopened = createGuestStore(storage);
    expect(reopened.course()).toBe('en');
    expect(reopened.session('estragada')).toBeUndefined();
    expect(ids(reopened)).toHaveLength(2);
    expect(reopened.completedLessonIds()).toEqual([lesson.id]);
    const api = server();
    const sync = make({ storage, guestStore: reopened, send: api.send });
    await signIn(sync, api, 'user-a');
    expect(api.posts.flatMap((p) => p.ids)).toHaveLength(2);
  });

  it('a mesma lição feita em duas abas ao mesmo tempo vale a primeira vez só uma vez', () => {
    const { storage, hook } = hooked();
    const tab1 = createGuestStore(storage);
    const tab2 = createGuestStore(storage);
    let done = false;
    let other = 0;
    hook.before = (op) => {
      if (op !== 'write' || done) return;
      done = true;
      other = tab2.completeLesson(completion).xpAwarded;
    };
    const mine = tab1.completeLesson(completion).xpAwarded;
    delete hook.before;
    const total = createGuestStore(storage).xp();
    expect(total).toBeLessThan(mine + other);
    expect(total).toBeGreaterThanOrEqual(Math.max(mine, other));
  });
});
