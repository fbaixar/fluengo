export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Gesto curto (Web Animations), só para quem não pediu menos movimento. */
export function gesture(element: Element, frames: Keyframe[], duration: number) {
  if (!reducedMotion() && !document.hidden) {
    element.animate?.(frames, { duration, easing: 'ease-out' });
  }
}
