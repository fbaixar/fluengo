// Um lugar só guarda o idioma escolhido e o informa ao site. Outra aba acompanha a troca.
import type { LearnerLocale } from '@fluengo/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useSession } from '../data/session.tsx';
import { guestStore } from '../storage/guest.ts';
import { LanguageChooser } from './LanguageChooser.tsx';
import {
  browserLanguages,
  isLearnerLocale,
  languageChangeEvent,
  languageStorageKey,
  readStoredLanguage,
  writeStoredLanguage,
} from './device.ts';
import { decideInitialLanguage } from './language.ts';

interface LanguageContextValue {
  /** Idioma efetivo; em telas de conta/senha pode ser a sugestão temporária, sem gravar. */
  locale: LearnerLocale | null;
  /** Idioma efetivamente salvo no aparelho (ou pt-BR para quem já tinha progresso). */
  saved: LearnerLocale | null;
  suggested: LearnerLocale | null;
  choose: (locale: LearnerLocale) => void;
  setLocale: (locale: LearnerLocale) => void;
}

const Context = createContext<LanguageContextValue | undefined>(undefined);

export function useLanguage(): LanguageContextValue {
  const value = useContext(Context);
  const [fallback] = useState<LanguageContextValue>(() => {
    const saved = readStoredLanguage();
    const apply = (locale: LearnerLocale) => {
      writeStoredLanguage(locale);
    };
    return {
      locale: saved ?? 'pt-BR',
      saved,
      suggested: null,
      choose: apply,
      setLocale: apply,
    };
  });
  return value ?? fallback;
}

/** Telas de conta e senha não ficam presas à escolha de idioma. */
export function isAccountRoute(pathname: string): boolean {
  return (
    pathname === '/entrar' ||
    pathname === '/criar-conta' ||
    pathname === '/recuperar-senha' ||
    /^\/perfil\/[^/]+/.test(pathname)
  );
}

function hasGuestProgress(): boolean {
  try {
    const storage = window.localStorage;
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith('fluengo.guest')) return true;
    }
  } catch {
    // Sem listar o armazenamento, vale o que o visitante ainda lembra neste aparelho.
  }
  return (
    guestStore.course() !== undefined || guestStore.unsent() > 0 || guestStore.ledger().length > 0
  );
}

interface State {
  stored: LearnerLocale | null;
  suggested: LearnerLocale | null;
}

function initialState(signedIn: boolean): State {
  const saved = readStoredLanguage();
  if (saved) return { stored: saved, suggested: null };
  if (signedIn || hasGuestProgress()) {
    writeStoredLanguage('pt-BR');
    return { stored: 'pt-BR', suggested: null };
  }
  const decision = decideInitialLanguage({ saved: null, languages: browserLanguages() });
  return {
    stored: null,
    suggested: decision.source === 'browser' ? decision.locale : null,
  };
}

export function LanguageProvider({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const { source } = useSession();
  const [state, setState] = useState<State>(() => initialState(source.signedIn));

  useEffect(() => {
    if (state.stored !== null) return;
    if (!source.signedIn && !hasGuestProgress()) return;
    writeStoredLanguage('pt-BR');
    setState((current) => ({ ...current, stored: 'pt-BR' }));
  }, [source.signedIn, state.stored]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== languageStorageKey) return;
      if (event.newValue === null) {
        setState((current) => ({ ...current, stored: null }));
        return;
      }
      if (!isLearnerLocale(event.newValue)) return;
      setState((current) => ({ ...current, stored: event.newValue as LearnerLocale }));
    };
    const onChange = (event: Event) => {
      const next = (event as CustomEvent<unknown>).detail;
      if (!isLearnerLocale(next)) return;
      setState((current) => (current.stored === next ? current : { ...current, stored: next }));
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(languageChangeEvent, onChange);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(languageChangeEvent, onChange);
    };
  }, []);

  const temporary =
    state.stored === null && isAccountRoute(pathname) ? (state.suggested ?? 'pt-BR') : null;
  const locale = state.stored ?? temporary;

  useEffect(() => {
    if (locale) document.documentElement.lang = locale;
  }, [locale]);

  const apply = useCallback((locale: LearnerLocale) => {
    writeStoredLanguage(locale);
    setState((current) => ({ ...current, stored: locale }));
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      saved: state.stored,
      suggested: state.suggested,
      choose: apply,
      setLocale: apply,
    }),
    [locale, state.stored, state.suggested, apply],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Antes da apresentação, pergunta o idioma e guarda a única escolha da pessoa. */
export function LanguageGate({ children }: { children: ReactNode }) {
  const { locale, suggested, choose } = useLanguage();
  if (!locale) {
    return (
      <main className="lang-gate">
        <LanguageChooser suggested={suggested} onChoose={choose} />
      </main>
    );
  }
  return <>{children}</>;
}
