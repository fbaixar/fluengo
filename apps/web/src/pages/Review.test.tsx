// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '../data/session.tsx';
import { guestStore } from '../storage/guest.ts';
import { courseDetail } from '../testing/lesson.ts';
import { fakeApi } from '../testing/server.ts';
import ReviewPage from './Review.tsx';

const item = (itemId: string, pt: string, dueOn: string) => ({
  itemId,
  vocabularyId: itemId,
  target: itemId,
  pt,
  dueOn,
});

let queue = [item('apple', 'maçã', '2026-03-01')];
let broken = false;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(2026, 2, 1, 23, 59));
  queue = [item('apple', 'maçã', '2026-03-01')];
  broken = false;
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
  // A revisão pede conta.
  localStorage.setItem('fluengo.user', 'u1');
  vi.stubGlobal(
    'fetch',
    vi.fn(
      fakeApi((path) => {
        if (path === '/session') {
          return { user: { id: 'u1', email: 'ana@example.com', role: 'user' } };
        }
        if (path !== '/review') return courseDetail;
        if (broken) throw new Error('sem rede');
        return { items: queue };
      }),
    ),
  );
  guestStore.setCourse('en');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const open = () =>
  render(
    <MemoryRouter>
      <SessionProvider>
        <ReviewPage />
      </SessionProvider>
    </MemoryRouter>,
  );
const asks = (pt: string) => screen.findByRole('heading', { level: 2, name: new RegExp(pt) });
const field = () => screen.getByRole<HTMLInputElement>('textbox');
/** Passa a meia-noite e deixa a tela conferir o dia. */
async function nextDay() {
  vi.setSystemTime(new Date(2026, 2, 2, 0, 1));
  queue = [item('bread', 'pão', '2026-03-02')];
  await act(() => vi.advanceTimersByTimeAsync(31_000));
}

describe('revisão aberta na virada do dia de estudo', () => {
  it('sem resposta em andamento, busca a fila do novo dia', async () => {
    open();
    await asks('maçã');
    await nextDay();
    expect(await asks('pão')).toBeTruthy();
  });

  it('não apaga o que está sendo escrito e renova ao terminar o item', async () => {
    queue = [item('apple', 'maçã', '2026-03-01'), item('milk', 'leite', '2026-03-01')];
    open();
    await asks('maçã');
    fireEvent.change(field(), { target: { value: 'appl' } });
    await nextDay();
    expect(field().value).toBe('appl');

    fireEvent.change(field(), { target: { value: 'apple' } });
    fireEvent.click(screen.getByRole('button', { name: 'Conferir' }));
    await screen.findByText('Acerto!');
    await act(() => vi.advanceTimersByTimeAsync(31_000));
    // O resultado continua até a pessoa seguir.
    expect(screen.getByText('Acerto!')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await asks('pão')).toBeTruthy();
  });

  it('se a fila nova não chegar, fica a sessão aberta e tenta de novo', async () => {
    open();
    await asks('maçã');
    broken = true;
    await nextDay();
    expect(await asks('maçã')).toBeTruthy();
    broken = false;
    await act(() => vi.advanceTimersByTimeAsync(31_000));
    expect(await asks('pão')).toBeTruthy();
  });
});
