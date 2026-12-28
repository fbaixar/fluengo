// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';

function prefers(query: string, dark: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((value: string) => ({
      matches: value.includes('prefers-color-scheme')
        ? dark
        : value.includes('prefers-reduced-motion'),
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
  return query;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe('tema na primeira visita', () => {
  it.each([true, false])(
    'aplica o tema do sistema antes de existir cabeçalho (escuro=%s)',
    async (dark) => {
      prefers('', dark);
      render(
        <MemoryRouter>
          <App />
        </MemoryRouter>,
      );
      expect(screen.getByRole('heading', { name: /Qual idioma/ })).toBeTruthy();
      await waitFor(() =>
        expect(document.documentElement.dataset.theme).toBe(dark ? 'dark' : 'light'),
      );
    },
  );

  it('escolha salva de tema vale mais que o sistema', async () => {
    prefers('', true);
    localStorage.setItem('fluengo.theme', 'light');
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
  });
});
