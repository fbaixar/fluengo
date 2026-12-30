// @vitest-environment jsdom
// Lição em andamento com dono e troca de conta percebida em outra aba.
import type { LessonSession } from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guestStore } from '../storage/guest.ts';
import type { Sync } from '../sync/index.ts';
import { completeLesson } from '../testing/guest.ts';
import { version } from '../testing/lesson.ts';
import { SessionProvider, useSession } from './session.tsx';
import type { Source } from './source.ts';

const idle = {
  status: 'idle' as const,
  pending: 0,
  rejected: 0,
  saved: true,
  failure: null,
  retryAt: null,
};
const sync = {
  setAccount: vi.fn(),
  adopt: vi.fn(),
  stamp: vi.fn(),
  visitOf: vi.fn(),
  enqueue: vi.fn(() => 'saved' as const),
  flush: vi.fn(async () => idle),
  getState: () => idle,
  rejectedEvents: () => [],
  subscribe: () => () => {},
  forget: () => {},
  dispose: () => {},
} satisfies Sync;

const lesson: LessonSession = {
  lessonId: 'en-pre-a1-u01-l01',
  lessonVersion: version,
  queue: ['s1'],
  records: {},
} as never;

const device = {
  visit: () => null,
  ready: async () => true,
  renew: async () => true,
  recover: async () => true,
  subscribe: () => () => {},
};

let current: Source;
let mounts = 0;
let signIn: (id: string) => void;
let signOut: () => void;

function Probe() {
  const session = useSession();
  current = session.source;
  signIn = (id) => session.signIn({ id, email: `${id}@example.com`, role: 'user' });
  signOut = session.signOut;
  const [mine] = useState(() => ++mounts);
  useEffect(() => {}, [mine]);
  return (
    <button type="button" onClick={() => {}}>
      {session.source.owner}
    </button>
  );
}
const open = () =>
  render(
    <MemoryRouter>
      <SessionProvider sync={sync} device={device}>
        <Probe />
      </SessionProvider>
    </MemoryRouter>,
  );
const owner = () => screen.getByRole('button').textContent;
/** O que a outra aba faz: grava a conta e o navegador avisa esta. */
function otherTab(id: string | null) {
  if (id) localStorage.setItem('fluengo.user', id);
  else localStorage.removeItem('fluengo.user');
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'fluengo.user' })));
}

beforeEach(() => {
  localStorage.clear();
  sync.setAccount.mockClear();
  sync.enqueue.mockClear();
  mounts = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 500 })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('lição em andamento tem dono', () => {
  const saved = () => current.lessons.session(lesson.lessonId);

  it('B não vê a de A, entrando por cima da sessão encerrada, e A a reencontra', () => {
    open();
    act(() => signIn('a'));
    current.lessons.saveSession(lesson);
    // A sessão acaba e outra pessoa entra sem passar por "Sair".
    act(() => signIn('b'));
    expect(saved()).toBeUndefined();
    act(() => signOut());
    expect(saved()).toBeUndefined();
    act(() => signIn('a'));
    expect(saved()).toEqual(lesson);
  });

  it('a lição de A continua dela quando há evento de visitante sem envio', () => {
    completeLesson(guestStore, { lessonId: 'x', lessonVersion: version });
    open();
    act(() => signIn('a'));
    current.lessons.saveSession(lesson);
    act(() => signOut());
    expect(saved()).toBeUndefined();
    act(() => signIn('b'));
    expect(saved()).toBeUndefined();
  });

  it('a lição começada como visitante segue para a conta que entra', () => {
    open();
    current.lessons.saveSession(lesson);
    act(() => signIn('a'));
    expect(saved()).toEqual(lesson);
    act(() => signOut());
    expect(saved()).toBeUndefined();
  });
});

describe('troca de conta em outra aba', () => {
  it('troca a fonte, o envio e monta a tela de novo', () => {
    open();
    act(() => signIn('a'));
    const before = mounts;
    otherTab('b');
    expect(owner()).toBe('b');
    expect(sync.setAccount).toHaveBeenLastCalledWith('b');
    expect(mounts).toBeGreaterThan(before);
    otherTab(null);
    expect(owner()).toBe('guest');
    expect(sync.setAccount).toHaveBeenLastCalledWith(null);
  });

  it.each(['antes', 'depois'])(
    'nada que A começou sai com a sessão de B (%s do aviso)',
    async (when) => {
      open();
      act(() => signIn('a'));
      const old = current;
      if (when === 'depois') otherTab('b');
      else localStorage.setItem('fluengo.user', 'b');
      vi.mocked(fetch).mockClear();

      await expect(old.buy('mirtilos')).rejects.toThrow();
      await expect(old.feed('mirtilos')).rejects.toThrow();
      await expect(old.wear('chapeu', null)).rejects.toThrow();
      await expect(old.rename('Bia')).rejects.toThrow();
      await expect(old.saveWeeklyGoal('en', 3)).rejects.toThrow();
      await expect(
        old.completeStory({
          eventId: crypto.randomUUID(),
          course: 'en',
          storyId: 's',
          occurredAt: new Date().toISOString(),
        }),
      ).rejects.toThrow();
      expect(() =>
        old.holdReview({
          eventId: crypto.randomUUID(),
          itemId: 'i',
          text: 't',
          occurredAt: new Date().toISOString(),
        }),
      ).toThrow();
      old.recordAnswer({
        lessonId: 'l',
        lessonVersion: version,
        stepId: 's',
        answer: { type: 'type', text: 'x' },
      });
      expect(old.completeLesson({ lessonId: 'l', lessonVersion: version } as never).saved).toBe(
        false,
      );
      expect(sync.enqueue).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('quem entra nesta própria aba não perde a tela', () => {
    open();
    const before = mounts;
    act(() => signIn('a'));
    expect(mounts).toBe(before);
    fireEvent.click(screen.getByRole('button'));
  });
});
