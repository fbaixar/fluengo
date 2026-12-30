// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { detectLanguage, readStoredLanguage } from './device.ts';
import { LanguageToggle } from './LanguageToggle.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('troca o idioma com um toque', () => {
  render(
    <MemoryRouter>
      <LanguageToggle />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'ES, Español' }));
  expect(readStoredLanguage()).toBe('es-CO');
});

it('só aceita do servidor um idioma atendido', async () => {
  const answer = (locale: unknown) => vi.stubGlobal('fetch', async () => Response.json({ locale }));
  answer('es-CO');
  expect(await detectLanguage()).toBe('es-CO');
  answer('fr-FR');
  expect(await detectLanguage()).toBeNull();
  vi.stubGlobal('fetch', async () => {
    throw new Error('sem rede');
  });
  expect(await detectLanguage()).toBeNull();
});
