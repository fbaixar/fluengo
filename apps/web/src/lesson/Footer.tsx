import { useRef, type MouseEvent, type ReactNode } from 'react';

/**
 * Rodapé da lição. Um segundo toque rápido cai no botão que acabou de tomar o lugar do
 * anterior; por isso ignoramos toques seguidos. O teclado continua imediato.
 */
export function useTapGuard() {
  const last = useRef(-Infinity);
  return (act: () => void) => (event: MouseEvent) => {
    if (event.detail > 0) {
      const now = performance.now();
      if (event.detail > 1 || now - last.current < 350) return event.preventDefault();
      last.current = now;
    }
    act();
  };
}

export function Footer({ children }: { children: ReactNode }) {
  return (
    <footer>
      <div className="bar">{children}</div>
    </footer>
  );
}
