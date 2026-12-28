// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '../data/session.tsx';
import { guestStore } from '../storage/guest.ts';
import { LanguageGate, LanguageProvider, useLanguage } from './LanguageProvider.tsx';
import { copy } from './messages/ui.ts';

function LocaleView() {
  const { locale, saved } = useLanguage();
  return (
    <output data-testid="locale" data-saved={saved ?? ''}>
      {locale ?? 'none'}
    </output>
  );
}

function open(pathname = '/', withSession = false) {
  const view = (
    <LanguageProvider pathname={pathname}>
      <LanguageGate>
        <LocaleView />
      </LanguageGate>
    </LanguageProvider>
  );
  return render(withSession ? <SessionProvider>{view}</SessionProvider> : view);
}

const locale = () => screen.getByTestId('locale').textContent;
const saved = () => screen.getByTestId('locale').getAttribute('data-saved');

function reducedMotion() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('idioma escolhido no site', () => {
  it('lê e usa fluengo.language sem perguntar de novo', () => {
    localStorage.setItem('fluengo.language', 'es-CO');
    open();
    expect(locale()).toBe('es-CO');
    expect(saved()).toBe('es-CO');
    expect(screen.queryByRole('heading', { name: /Qual idioma/ })).toBeNull();
  });

  it('primeira visita pergunta com a sugestão do navegador e guarda a escolha', async () => {
    reducedMotion();
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-MX', 'pt-BR']);
    open();
    expect(screen.getByRole('heading', { name: /Qual idioma/ })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Hablo español/ }).getAttribute('data-suggested'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Falo português/ }));
    expect((await screen.findByTestId('locale')).textContent).toBe('pt-BR');
    expect(saved()).toBe('pt-BR');
    expect(localStorage.getItem('fluengo.language')).toBe('pt-BR');
  });

  it('sem armazenamento disponível, a escolha continua valendo na memória', async () => {
    reducedMotion();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    open();
    fireEvent.click(screen.getByRole('button', { name: /Hablo español/ }));
    expect((await screen.findByTestId('locale')).textContent).toBe('es-CO');
    expect(saved()).toBe('es-CO');
  });

  it('visitante antigo com progresso não é perguntado: fica pt-BR e grava a escolha', () => {
    guestStore.setCourse('en');
    open();
    expect(screen.queryByRole('heading', { name: /Qual idioma/ })).toBeNull();
    expect(locale()).toBe('pt-BR');
    expect(localStorage.getItem('fluengo.language')).toBe('pt-BR');
  });

  it('quem já tem sessão não é perguntado: fica pt-BR e grava a escolha', () => {
    localStorage.setItem('fluengo.user', 'u1');
    open('/', true);
    expect(screen.queryByRole('heading', { name: /Qual idioma/ })).toBeNull();
    expect(locale()).toBe('pt-BR');
    expect(localStorage.getItem('fluengo.language')).toBe('pt-BR');
  });

  it('outra aba acompanha a troca feita pelo armazenamento', () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    open();
    expect(locale()).toBe('pt-BR');
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'fluengo.language',
          oldValue: 'pt-BR',
          newValue: 'es-CO',
        }),
      );
    });
    expect(locale()).toBe('es-CO');
    expect(saved()).toBe('es-CO');
  });

  it('trocar o idioma redesenha os textos sem remontar a tela', () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    function Stateful() {
      const { locale } = useLanguage();
      const [count, setCount] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setCount((value) => value + 1)}>
            contar
          </button>
          <output data-testid="count">{count}</output>
          <output data-testid="greeting">
            {locale}: {copy().oi}
          </output>
        </>
      );
    }
    render(
      <LanguageProvider pathname="/">
        <LanguageGate>
          <Stateful />
        </LanguageGate>
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'contar' }));
    expect(screen.getByTestId('count').textContent).toBe('1');
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'fluengo.language', newValue: 'es-CO' }),
      );
    });
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('greeting').textContent).toBe('es-CO: ¡Hola!');
  });

  it.each([
    '/recuperar-senha',
    '/recuperar-senha/',
    '/Recuperar-Senha/',
    '/entrar/',
    '/ENTRAR',
    '/criar-conta/',
    '/Criar-Conta/',
    '/perfil/senha/',
    '/Perfil/Dados/',
    '/recuperar-senha/?origem=email',
  ])('conta e senha (%) não bloqueiam nem gravam a sugestão temporária', (path) => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-CO']);
    open(path);
    expect(screen.queryByRole('heading', { name: /Qual idioma/ })).toBeNull();
    expect(locale()).toBe('es-CO');
    expect(saved()).toBe('');
    expect(localStorage.getItem('fluengo.language')).toBeNull();
  });

  it('conta e senha não guardam a sugestão e a apresentação ainda pergunta', () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-CO']);
    open('/recuperar-senha');
    expect(locale()).toBe('es-CO');
    expect(localStorage.getItem('fluengo.language')).toBeNull();
    cleanup();
    open('/');
    expect(screen.getByRole('heading', { name: /Qual idioma/ })).toBeTruthy();
  });
});
