import { useRef, type MouseEvent } from 'react';

/**
 * Um segundo toque rápido cai no botão que acabou de tomar o lugar do anterior; por isso
 * ignoramos toques seguidos. O teclado (`detail` 0) continua imediato. `arm` recomeça a espera
 * quando uma tela nova aparece sozinha, como depois de uma resposta da rede.
 */
export function useTapGuard() {
  const last = useRef(-Infinity);
  const guard = (act: () => void) => (event: MouseEvent) => {
    if (event.detail > 0) {
      const now = performance.now();
      if (event.detail > 1 || now - last.current < 350) return;
      last.current = now;
    }
    act();
  };
  const arm = () => {
    last.current = performance.now();
  };
  return { guard, arm };
}
