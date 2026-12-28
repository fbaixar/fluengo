// Movimento só perto da tela e com a aba visível. Sem IntersectionObserver, tudo fica parado no
// estado final: a tela continua inteira e utilizável.
import { useEffect, useRef, useState, type RefObject } from 'react';

export function useHiddenTab() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return hidden;
}

/** Devolve a referência de um cenário e se ele está visível na janela. */
export function useInView<T extends HTMLElement>(
  threshold = 0.05,
): { ref: RefObject<T | null>; near: boolean } {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === element) setNear(entry.isIntersecting);
        }
      },
      { threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold]);
  return { ref, near };
}

/** Marca `data-near` em cada filho com `data-ambient` conforme aparece na janela. */
export function useNearChildren<T extends HTMLElement>(key: string): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>('[data-ambient]')];
    if (typeof IntersectionObserver !== 'function') {
      items.forEach((item) => item.setAttribute('data-near', ''));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => entry.target.toggleAttribute('data-near', entry.isIntersecting)),
      { threshold: 0.1 },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [key]);
  return ref;
}
