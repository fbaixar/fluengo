// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sync, SyncState } from '../sync/index.ts';
import { guestStore } from '../storage/guest.ts';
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
    enqueue: vi.fn(),
    flush: vi.fn(async () => current),
    getState: () => current,
    rejectedEvents: () => [],
    subscribe: () => () => {},
    dispose: () => {},
  } satisfies Sync;
}
const study = () =>
  guestStore.completeLesson({ course: 'en', lessonId: 'a', lessonVersion: version, units: [] });
const user = { id: 'u1', email: 'voce@example.com', role: 'user' as const };

function Buttons() {
  const { signIn, signOut } = useSession();
  return (
    <>
      <button onClick={() => signIn(user)}>entrar</button>
      <button onClick={signOut}>sair</button>
    </>
  );
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const open = (sync: Sync) =>
  render(
    <MemoryRouter>
      <SessionProvider sync={sync}>
        <Buttons />
        <SyncNotice />
      </SessionProvider>
    </MemoryRouter>,
  );

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('conta no envio', () => {
  it('liga a conta ao entrar e desliga ao sair', () => {
    const sync = fakeSync();
    open(sync);
    press('entrar');
    expect(sync.setAccount).toHaveBeenLastCalledWith('u1');
    press('sair');
    expect(sync.setAccount).toHaveBeenLastCalledWith(null);
  });

  it('ao sair, o que já subiu não fica para a próxima pessoa', () => {
    guestStore.setCourse('en');
    study();
    // O envio tira do registro os eventos confirmados; o livro continua.
    const saved = JSON.parse(localStorage.getItem('fluengo.guest.v1')!);
    localStorage.setItem('fluengo.guest.v1', JSON.stringify({ ...saved, events: [] }));
    open(fakeSync());
    press('entrar');
    press('sair');
    expect(guestStore.xp()).toBe(0);
    expect(guestStore.course()).toBe('en');
  });

  it('ao sair, o que ainda não subiu continua guardado', () => {
    study();
    open(fakeSync());
    press('entrar');
    press('sair');
    expect(guestStore.unsent()).toBe(1);
    expect(guestStore.xp()).toBeGreaterThan(0);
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

  it('não mostra nada para visitante', () => {
    open(fakeSync({ status: 'pending', pending: 2 }));
    expect(document.querySelector('.sync')).toBeNull();
  });
});
