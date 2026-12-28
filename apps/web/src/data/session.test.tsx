// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markStoryOpened, markStoryRead, storyState } from '../stories/reading.ts';
import { createSync, type Sync, type SyncState } from '../sync/index.ts';
import { guestStore } from '../storage/guest.ts';
import { completeLesson } from '../testing/guest.ts';
import { version } from '../testing/lesson.ts';
import { SyncNotice } from '../ui/SyncNotice.tsx';
import { SessionProvider, useSession } from './session.tsx';

const idle: SyncState = {
  status: 'idle',
  pending: 0,
  rejected: 0,
  saved: true,
  failure: null,
  retryAt: null,
};
function fakeSync(state: Partial<SyncState> = {}) {
  const current = { ...idle, ...state };
  return {
    setAccount: vi.fn(),
    adopt: vi.fn(),
    stamp: vi.fn(),
    enqueue: vi.fn(),
    flush: vi.fn(async () => current),
    getState: () => current,
    rejectedEvents: () => [],
    subscribe: () => () => {},
    dispose: () => {},
  } satisfies Sync;
}
const study = () => completeLesson(guestStore, { lessonId: 'a', lessonVersion: version });
const sendAll = () => {
  for (const { events } of guestStore.syncBatches())
    for (const { eventId } of events) guestStore.settle(eventId);
};
function fakeDevice() {
  return {
    visit: () => null,
    ready: vi.fn(async () => true),
    renew: vi.fn(async () => true),
    recover: vi.fn(async () => true),
    subscribe: () => () => {},
  };
}
let device = fakeDevice();
const user = { id: 'u1', email: 'voce@example.com', role: 'user' as const };
const otherUser = { id: 'u2', email: 'outra@example.com', role: 'user' as const };

function Buttons() {
  const { signIn, signOut } = useSession();
  return (
    <>
      <button onClick={() => signIn(user)}>entrar</button>
      <button onClick={() => signIn(otherUser)}>entrar b</button>
      <button onClick={signOut}>sair</button>
    </>
  );
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const open = (sync: Sync) =>
  render(
    <MemoryRouter>
      <SessionProvider sync={sync} device={device}>
        <Buttons />
        <SyncNotice />
      </SessionProvider>
    </MemoryRouter>,
  );

const createdSyncs: Sync[] = [];
function realSync() {
  const net = { user: 'u1', failSync: false };
  const send = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'GET' && url.endsWith('/session')) {
      return new Response(
        JSON.stringify({
          user: { id: net.user, email: `${net.user}@example.com`, role: 'user' },
        }),
        { status: 200 },
      );
    }
    if (method === 'POST' && url.endsWith('/progress/sync')) {
      if (net.failSync) return new Response('{}', { status: 503 });
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        events: { eventId: string }[];
      };
      return new Response(
        JSON.stringify({
          results: body.events.map(({ eventId }) => ({ eventId, status: 'applied' })),
        }),
        { status: 200 },
      );
    }
    return new Response('{}', { status: 404 });
  });
  const sync = createSync({ send: send as typeof fetch, autoSync: false, locks: null });
  createdSyncs.push(sync);
  return { sync, net };
}
const flush = async (sync: Sync) => {
  await act(async () => {
    await sync.flush();
  });
};
const storyEvent = (storyId: string) => ({
  kind: 'story' as const,
  eventId: crypto.randomUUID(),
  course: 'en' as const,
  storyId,
  occurredAt: new Date().toISOString(),
});
const finishStory = (storyId: string) => {
  guestStore.setCourse('en');
  guestStore.add(storyEvent(storyId), null);
  markStoryRead('guest', 'en', storyId);
};
const journal = () =>
  JSON.parse(localStorage.getItem('fluengo.stories.v1') ?? '{}') as Record<string, unknown>;

beforeEach(() => {
  localStorage.clear();
  device = fakeDevice();
});
afterEach(() => {
  for (const sync of createdSyncs.splice(0)) sync.dispose();
  cleanup();
});

describe('conta no envio', () => {
  it('liga a conta ao entrar e desliga ao sair', () => {
    const sync = fakeSync();
    open(sync);
    press('entrar');
    expect(sync.setAccount).toHaveBeenLastCalledWith('u1');
    press('sair');
    expect(sync.setAccount).toHaveBeenLastCalledWith(null);
  });

  it('entrar e sair pedem a visita nova e a entrada fica com a fila na hora', () => {
    const sync = fakeSync();
    open(sync);
    press('entrar');
    expect(sync.adopt).toHaveBeenLastCalledWith('u1');
    expect(device.renew).toHaveBeenCalledTimes(1);
    // Confirmar a mesma conta não é outra entrada.
    press('entrar');
    expect(sync.adopt).toHaveBeenCalledTimes(1);
    expect(device.renew).toHaveBeenCalledTimes(1);
    press('sair');
    expect(device.renew).toHaveBeenCalledTimes(2);
  });

  it('ao sair, o que ainda não subiu continua guardado', () => {
    study();
    open(fakeSync());
    press('entrar');
    press('sair');
    expect(guestStore.unsent()).toBe(1);
  });

  it('ao sair, o curso fica e a história lida pelo visitante não passa para a próxima pessoa', () => {
    const story = 'en-story-good-night-samira';
    guestStore.setCourse('en');
    finishStory(story);
    open(fakeSync());
    press('entrar');
    sendAll();
    press('sair');
    expect(guestStore.course()).toBe('en');
    expect(storyState('guest', 'en', story)).toBe('new');
  });

  it('uma aba que ainda se acha visitante marca a história para quem entrou', () => {
    const story = 'en-story-the-elevator';
    open(fakeSync());
    press('entrar');
    markStoryOpened('guest', 'en', story);
    expect(storyState('u1', 'en', story)).toBe('reading');
    expect(journal()).not.toHaveProperty('guest');
  });

  it('histórias concluídas na versão anterior continuam lidas', () => {
    localStorage.setItem(
      'fluengo.guest.v1.event.antigo',
      JSON.stringify({
        order: '0',
        study: { entry: { kind: 'story', course: 'en', storyId: 'en-story-old' }, zone: 'UTC' },
      }),
    );
    open(fakeSync());
    expect(storyState('guest', 'en', 'en-story-old')).toBe('read');
    press('entrar');
    press('sair');
    cleanup();
    open(fakeSync());
    expect(storyState('guest', 'en', 'en-story-old')).toBe('new');
  });

  it('a meta que estava só no navegador sobe uma vez e sai depois da confirmação', async () => {
    localStorage.setItem('fluengo.guest.v1.goal.en', '5');
    const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', send);
    device = { ...fakeDevice(), visit: () => '11111111-1111-4111-8111-111111111111' } as never;
    open(fakeSync());
    await vi.waitFor(() => expect(guestStore.legacyGoals()).toEqual([]));
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(send.mock.calls[0]![1]!.body))).toEqual({ course: 'en', days: 5 });
    vi.unstubAllGlobals();
  });

  it('sem confirmação, a meta antiga continua no aparelho', async () => {
    localStorage.setItem('fluengo.guest.v1.goal.en', '5');
    const send = vi.fn(async () => new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', send);
    device = { ...fakeDevice(), visit: () => '11111111-1111-4111-8111-111111111111' } as never;
    open(fakeSync());
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    expect(guestStore.legacyGoals()).toEqual([{ course: 'en', days: 5 }]);
    vi.unstubAllGlobals();
  });
  it('move as marcas do visitante ao entrar e não deixa sobra para a próxima', () => {
    const story = 'en-story-the-elevator';
    const other = 'en-story-where-is-my-key';
    markStoryRead('guest', 'en', story);
    markStoryOpened('guest', 'es-CO', other);
    open(fakeSync());
    press('entrar');
    expect(storyState('u1', 'en', story)).toBe('read');
    expect(storyState('u1', 'es-CO', other)).toBe('reading');
    expect(journal()).not.toHaveProperty('guest');
    // Conta que já tem marcas também recebe as do visitante e o visitante fica limpo.
    markStoryRead('guest', 'en', other);
    press('entrar');
    expect(storyState('u1', 'en', other)).toBe('read');
    expect(journal()).not.toHaveProperty('guest');
  });
});

describe('marcas de história seguem a posse do progresso do visitante', () => {
  it('se o envio de A falha, A sai e B entra, B não recebe as marcas de A', async () => {
    const story = 'en-story-good-night-samira';
    finishStory(story);
    const { sync, net } = realSync();
    open(sync);

    net.user = 'u1';
    press('entrar');
    net.failSync = true;
    await flush(sync);
    expect(storyState('u1', 'en', story)).toBe('read');
    expect(guestStore.unsent()).toBe(1);
    expect(journal()).not.toHaveProperty('guest');

    press('sair');
    expect(storyState('guest', 'en', story)).toBe('new');

    net.user = 'u2';
    press('entrar b');
    await flush(sync);
    expect(storyState('u2', 'en', story)).toBe('new');
    expect(storyState('u1', 'en', story)).toBe('read');
    expect(guestStore.unsent()).toBe(1);
  });

  it('B entra sem A sair e não herda as marcas do visitante que já são de A', async () => {
    const story = 'en-story-the-elevator';
    finishStory(story);
    const { sync, net } = realSync();
    open(sync);

    net.user = 'u1';
    press('entrar');
    await flush(sync);
    expect(storyState('u1', 'en', story)).toBe('read');
    expect(guestStore.unsent()).toBe(0);
    expect(journal()).not.toHaveProperty('guest');

    net.user = 'u2';
    press('entrar b');
    await flush(sync);
    expect(storyState('u2', 'en', story)).toBe('new');
    expect(storyState('u1', 'en', story)).toBe('read');
  });

  it('entrada repetida não duplica nem sobrescreve as marcas da mesma conta', async () => {
    const story = 'en-story-just-a-coffee';
    finishStory(story);
    const { sync, net } = realSync();
    open(sync);
    net.user = 'u1';
    press('entrar');
    await flush(sync);
    expect(storyState('u1', 'en', story)).toBe('read');
    expect(journal()).not.toHaveProperty('guest');

    press('entrar');
    await flush(sync);
    expect(storyState('u1', 'en', story)).toBe('read');
    expect(journal()).not.toHaveProperty('guest');

    press('sair');
    expect(storyState('guest', 'en', story)).toBe('new');
    expect(storyState('u2', 'en', story)).toBe('new');
  });

  it('conta que já tem marcas preserva as suas e recebe as do visitante sem deixar sobra', async () => {
    const mine = 'en-story-the-perfect-jacket';
    const fromGuest = 'en-story-where-is-my-key';
    markStoryRead('u1', 'en', mine);
    markStoryOpened('guest', 'en', mine);
    finishStory(fromGuest);
    const { sync, net } = realSync();
    open(sync);
    net.user = 'u1';
    press('entrar');
    await flush(sync);
    expect(storyState('u1', 'en', mine)).toBe('read');
    expect(storyState('u1', 'en', fromGuest)).toBe('read');
    expect(journal()).not.toHaveProperty('guest');

    press('sair');
    expect(storyState('guest', 'en', mine)).toBe('new');
    expect(storyState('guest', 'en', fromGuest)).toBe('new');
    expect(storyState('u2', 'en', mine)).toBe('new');
  });

  it('visitante novo depois de A sair fica sem as marcas de A', async () => {
    const story = 'en-story-rice-beans-and-tea';
    finishStory(story);
    const { sync, net } = realSync();
    open(sync);
    net.user = 'u1';
    press('entrar');
    await flush(sync);
    press('sair');
    expect(storyState('guest', 'en', story)).toBe('new');
    expect(storyState('u1', 'en', story)).toBe('read');
  });

  it('envio de A que falha e depois conclui guarda as marcas em A e limpa o visitante', async () => {
    const story = 'en-story-twelve-candles-please';
    finishStory(story);
    const { sync, net } = realSync();
    open(sync);
    net.user = 'u1';
    press('entrar');
    net.failSync = true;
    await flush(sync);
    expect(storyState('u1', 'en', story)).toBe('read');
    expect(journal()).not.toHaveProperty('guest');
    expect(guestStore.unsent()).toBe(1);

    net.failSync = false;
    await flush(sync);
    expect(guestStore.unsent()).toBe(0);
    expect(storyState('u1', 'en', story)).toBe('read');
    expect(journal()).not.toHaveProperty('guest');
    press('sair');
    expect(storyState('guest', 'en', story)).toBe('new');
    expect(storyState('u2', 'en', story)).toBe('new');
  });
});

describe('aviso do envio', () => {
  const shown = (state: Partial<SyncState>) => {
    open(fakeSync(state));
    press('entrar');
    return document.querySelector('.sync')?.textContent ?? '';
  };

  it.each([
    [{ status: 'pending', pending: 2 }, '2 registros esperando envio.'],
    [{ status: 'failed', pending: 1, failure: 'server' }, 'Não deu para enviar agora.'],
    [{ pending: 1, status: 'pending', saved: false }, 'não deixou guardar'],
    [{ status: 'failed', pending: 1, failure: 'account-changed' }, 'A conta deste navegador mudou'],
    [{ rejected: 1 }, 'A conta recusou 1 registro.'],
  ] as const)('%o', (state, text) => {
    expect(shown(state)).toContain(text);
  });

  it('não mostra nada quando tudo subiu', () => {
    expect(shown({})).toBe('');
  });

  it('o visitante também vê o que falta enviar, sem falar em conta', () => {
    open(fakeSync({ status: 'pending', pending: 2, rejected: 1 }));
    const text = document.querySelector('.sync')!.textContent;
    expect(text).toContain('2 registros esperando envio.');
    expect(text).toContain('O servidor recusou 1 registro.');
  });
});
