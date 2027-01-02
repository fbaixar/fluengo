import { applyLocale } from './locale.ts';
// Um lugar só guarda o idioma escolhido e o informa ao site. Outra aba acompanha a troca.
import type { LearnerLocale } from '@fluengo/contracts';
import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { matchPath } from 'react-router';
import { api } from '../api/client.ts';
import { useSession } from '../data/session.tsx';
import { guestStore } from '../storage/guest.ts';
import { LanguageChooser } from './LanguageChooser.tsx';
import { courseMeta } from './course.ts';
import {
  browserLanguages,
  detectLanguage,
  englishEnabled,
  isLearnerLocale,
  italianUiEnabled,
  italianEnabled,
  languageChangeEvent,
  languageStorageKey,
  readStoredLanguage,
  writeStoredLanguage,
} from './device.ts';
import { decideInitialLanguage, isCourseForAudience } from './language.ts';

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
    const decision = decideInitialLanguage({ saved, languages: browserLanguages() });
    const suggested = decision.source === 'browser' ? decision.locale : null;
    const apply = (locale: LearnerLocale) => {
      writeStoredLanguage(locale);
    };
    return {
      locale: saved ?? suggested ?? 'pt-BR',
      saved,
      suggested,
      choose: apply,
      setLocale: apply,
    };
  });
  return value ?? fallback;
}

const accountRoutes = [
  '/entrar',
  '/criar-conta',
  '/recuperar-senha',
  '/perfil/:section',
  '/privacidade',
  '/termos',
] as const;

/** Telas de conta, senha e textos legais não ficam presas à escolha de idioma (mesma regra do roteador). */
export function isAccountRoute(pathname: string): boolean {
  const path = pathname.split(/[?#]/, 1)[0] ?? pathname;
  return accountRoutes.some((route) => matchPath({ path: route, end: true }, path) !== null);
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
  return guestStore.course() !== undefined || guestStore.unsent() > 0;
}

interface State {
  stored: LearnerLocale | null;
  suggested: LearnerLocale | null;
  /** Curso de outro público de quem usava antes foi descartado ao abrir. */
  dropped?: boolean;
}

function savedCourseIsForeign(locale: LearnerLocale): boolean {
  const course = guestStore.course();
  return !!course && !isCourseForAudience(courseMeta(course), locale);
}

function temporaryLocale(state: State, pathname: string): LearnerLocale | null {
  return state.stored === null && isAccountRoute(pathname) ? (state.suggested ?? 'pt-BR') : null;
}

function initialState(signedIn: boolean): State {
  const saved = readStoredLanguage();
  if (saved) {
    // Curso que outra pessoa deixou salvo não prende quem entra com outra conta/público.
    const dropped = signedIn && savedCourseIsForeign(saved);
    if (dropped) guestStore.clearCourse();
    return { stored: saved, suggested: null, ...(dropped && { dropped: true }) };
  }
  if (signedIn || hasGuestProgress()) {
    writeStoredLanguage('pt-BR');
    const dropped = signedIn && savedCourseIsForeign('pt-BR');
    if (dropped) guestStore.clearCourse();
    return { stored: 'pt-BR', suggested: null, ...(dropped && { dropped: true }) };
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
  const [courseRevision, setCourseRevision] = useState(0);
  const owner = useRef(source.owner);

  useEffect(() => {
    if (state.stored !== null) return;
    if (!source.signedIn && !hasGuestProgress()) return;
    const chosen = state.suggested ?? 'pt-BR';
    writeStoredLanguage(chosen);
    setState((current) => (current.stored === null ? { ...current, stored: chosen } : current));
  }, [source.signedIn, state.stored, state.suggested]);

  // Ao trocar de conta (ou entrar numa conta), o curso salvo por quem estava antes não vale.
  useEffect(() => {
    const changed = owner.current !== source.owner;
    owner.current = source.owner;
    const active = source.signedIn
      ? (state.stored ?? 'pt-BR')
      : (state.stored ?? state.suggested ?? 'pt-BR');
    if (!active) return;
    if (!source.signedIn && !changed) return;
    const dropped = !!state.dropped;
    if (!dropped) {
      if (!savedCourseIsForeign(active)) return;
      guestStore.clearCourse();
      setCourseRevision((n) => n + 1);
    }
    if (dropped) setState((current) => ({ ...current, dropped: false }));
    if (!source.signedIn) return;
    const mine = source;
    let live = true;
    void (async () => {
      try {
        const { courses } = await api.courses(active);
        for (const course of courses) {
          if (!isCourseForAudience(course, active)) continue;
          try {
            const done = await mine.completedLessonIds(course.id);
            if (!live) return;
            if (done.length > 0) {
              if (guestStore.course() === undefined) {
                guestStore.setCourse(course.id);
                setCourseRevision((n) => n + 1);
              }
              break;
            }
          } catch {
            // Sem resposta de um curso, tenta o próximo.
          }
        }
      } catch {
        // Sem a lista, o curso fica limpo e a pessoa escolhe em /idiomas.
      }
    })();
    return () => {
      live = false;
    };
  }, [source, state.stored, state.suggested]);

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

  const temporary = temporaryLocale(state, pathname);
  const locale =
    state.stored ?? temporary ?? (source.signedIn ? (state.suggested ?? 'pt-BR') : null);
  applyLocale(locale);

  const apply = useCallback((locale: LearnerLocale) => {
    applyLocale(locale);
    writeStoredLanguage(locale);
    setState((current) => ({ ...current, stored: locale }));
  }, []);

  // O servidor diz o que está ligado; na primeira visita, o país também escolhe o idioma.
  const [ui, setUi] = useState(italianUiEnabled);
  const [english, setEnglish] = useState(englishEnabled);
  const [italian, setItalian] = useState(italianEnabled);
  useEffect(() => {
    let live = true;
    void detectLanguage().then((found) => {
      if (!live) return;
      setEnglish(englishEnabled());
      setUi(italianUiEnabled());
      setState((current) => {
        if (current.stored === 'it-IT' && !italianUiEnabled())
          return { ...current, stored: null, suggested: null };
        if (!current.stored) {
          const decision = decideInitialLanguage({ saved: null, languages: browserLanguages() });
          return { ...current, suggested: decision.source === 'browser' ? decision.locale : null };
        }
        return current;
      });
      setItalian(italianEnabled());
      // Inglês desligado de novo: quem tinha escolhido volta à escolha de idioma.
      if (!englishEnabled())
        setState((current) =>
          current.stored === 'en-US' ? { ...current, stored: null } : current,
        );
      // Italiano desligado de novo: o curso italiano salvo deixa de existir.
      const course = guestStore.course();
      if (
        (!italianEnabled() && course?.startsWith('it')) ||
        (!italianUiEnabled() && course?.endsWith('-it'))
      ) {
        guestStore.clearCourse();
        setCourseRevision((n) => n + 1);
      }
      if (state.stored === null && found && readStoredLanguage() === null) apply(found);
    });
    return () => {
      live = false;
    };
  }, [state.stored, apply]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      saved: state.stored,
      suggested: state.suggested,
      choose: apply,
      setLocale: apply,
    }),
    [locale, state.stored, state.suggested, apply, courseRevision, english, italian, ui],
  );
  // Nova identidade só para os elementos imediatos: a tela é redesenhada no idioma novo,
  // mas continua montada e guarda o estado do fluxo em andamento.
  const content = useMemo(
    () => Children.map(children, (child) => (isValidElement(child) ? cloneElement(child) : child)),
    [children, locale, english, italian, ui],
  );

  return <Context.Provider value={value}>{content}</Context.Provider>;
}

/** Antes da apresentação, pergunta o idioma e guarda a única escolha da pessoa. */
export function LanguageGate({ children }: { children: ReactNode }) {
  const { locale, suggested, choose } = useLanguage();
  const english = englishEnabled();
  const ui = italianUiEnabled();
  const content = useMemo(
    () => Children.map(children, (child) => (isValidElement(child) ? cloneElement(child) : child)),
    [children, locale, english, ui],
  );
  if (!locale) {
    return (
      <main className="lang-gate">
        <LanguageChooser suggested={suggested} onChoose={choose} />
      </main>
    );
  }
  return <>{content}</>;
}
