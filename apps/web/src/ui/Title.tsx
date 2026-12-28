import { copy } from '../language/messages/ui.ts';
import { useLanguage } from '../language/LanguageProvider.tsx';
import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';

/** Título da tela: recebe o foco quando a tela muda (não na primeira carga). */
export function Title({
  children,
  focus,
  passing,
}: {
  children: ReactNode;
  focus?: boolean;
  /** Título provisório ("carregando"): não vira o título da aba. */
  passing?: boolean;
}) {
  const { locale } = useLanguage();
  const ref = useRef<HTMLHeadingElement>(null);
  const initial = useLocation().key === 'default';
  const wanted = focus ?? !initial;
  useEffect(() => {
    if (!passing) document.title = `${ref.current?.textContent ?? ''} · ${copy().fluengo}`;
  }, [locale, passing]);
  useEffect(() => {
    if (!wanted) return;
    ref.current?.focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
    // Só na montagem: a tela nova traz um título novo.
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1}>
      {children}
    </h1>
  );
}
