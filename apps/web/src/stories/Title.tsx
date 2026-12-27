import { useEffect, useRef, type ReactNode } from 'react';

/** Título da tela: recebe o foco quando a tela aparece. Dê uma `key` nova a cada tela. */
export function Title({ children, focus = true }: { children: ReactNode; focus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focus) return;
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
