/** Movimento curto de gesto; com movimento reduzido ou sem Web Animations, o estado já mudou. */
export function gesture(element: Element | null, frames: Keyframe[], duration: number) {
  if (!element) return;
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  if (typeof document !== 'undefined' && document.hidden) return;
  const target = element as HTMLElement;
  if (typeof target.animate !== 'function') return;
  target.animate(frames, { duration, easing: 'ease-out' });
}
