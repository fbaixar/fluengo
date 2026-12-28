// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Update } from './Update.tsx';

function serviceWorkerWaiting() {
  const waiting = { state: 'installed', postMessage: vi.fn() };
  const reg = {
    waiting,
    installing: { addEventListener: vi.fn() },
    addEventListener: vi.fn(),
  };
  const workers = {
    register: vi.fn(async () => reg),
    controller: {},
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('navigator', { ...navigator, serviceWorker: workers });
  return workers;
}

function open(special?: 'chooser' | 'wrong') {
  render(
    <MemoryRouter>
      <Update />
      {special === 'chooser' && <div className="lang-chooser" />}
      {special === 'wrong' && <div className="lang-wrong" />}
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('aviso de versão nova', () => {
  it('aparece quando há versão esperando e a tela é comum', async () => {
    vi.stubEnv('PROD', true);
    const workers = serviceWorkerWaiting();
    open();
    expect(await screen.findByText(/Nova versão disponível/)).toBeTruthy();
    expect(workers.register).toHaveBeenCalledWith('/sw.js', { updateViaCache: 'none' });
  });

  it.each(['chooser', 'wrong'] as const)('não aparece sobre a tela %s', async (special) => {
    vi.stubEnv('PROD', true);
    const workers = serviceWorkerWaiting();
    open(special);
    await waitFor(() => expect(workers.register).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(/Nova versão disponível/)).toBeNull());
  });

  it('some quando o aviso de outro público entra na tela e volta quando ele sai', async () => {
    vi.stubEnv('PROD', true);
    serviceWorkerWaiting();
    render(
      <MemoryRouter>
        <Update />
        <div data-testid="screen" />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Nova versão disponível/)).toBeTruthy();
    const host = screen.getByTestId('screen');
    const wrong = document.createElement('div');
    wrong.className = 'lang-wrong';
    act(() => {
      host.append(wrong);
    });
    await waitFor(() => expect(screen.queryByText(/Nova versão disponível/)).toBeNull());
    act(() => {
      wrong.remove();
    });
    expect(await screen.findByText(/Nova versão disponível/)).toBeTruthy();
  });
});
