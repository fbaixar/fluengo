// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectLanguage, englishEnabled, readStoredLanguage } from './device.ts';
import { decideInitialLanguage } from './language.ts';
import { LanguageChooser } from './LanguageChooser.tsx';

const answer = (body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body))),
  );

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('inglês escondido', () => {
  it('desligado: não detecta, não aceita escolha salva e não mostra a opção', async () => {
    localStorage.setItem('fluengo.language', 'en-US');
    answer({ locale: 'en-US', englishEnabled: false });
    expect(await detectLanguage()).toBeNull();
    expect(englishEnabled()).toBe(false);
    expect(readStoredLanguage()).toBeNull();
    expect(decideInitialLanguage({ languages: ['en-US', 'pt-BR'] }).locale).toBe('pt-BR');
    render(<LanguageChooser onChoose={() => {}} />);
    expect(screen.queryByText('I speak English')).toBeNull();
  });

  it('ligado: detecta e mostra a opção', async () => {
    answer({ locale: 'en-US', englishEnabled: true });
    expect(await detectLanguage()).toBe('en-US');
    expect(decideInitialLanguage({ languages: ['en-GB', 'pt-BR'] }).locale).toBe('en-US');
    render(<LanguageChooser onChoose={() => {}} />);
    expect(screen.getByText('I speak English')).toBeTruthy();
  });
});
