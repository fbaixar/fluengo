import { formatValue } from '../language/locale.ts';
import { useEffect, useRef, useState } from 'react';

const DURATION = 720;

export function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Conta até o total com requestAnimationFrame; oculto ou com movimento reduzido, já mostra o total. */
export function useAnimatedNumber(target: number, duration = DURATION) {
  const [shown, setShown] = useState(() =>
    reducedMotion() || typeof requestAnimationFrame !== 'function' || document.hidden ? target : 0,
  );
  const current = useRef(shown);
  current.current = shown;

  useEffect(() => {
    if (reducedMotion() || typeof requestAnimationFrame !== 'function' || document.hidden) {
      setShown(target);
      return;
    }
    const from = current.current;
    if (from === target) return;
    let frame = 0;
    let start: number | undefined;
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / duration);
      if (progress >= 1 || document.hidden || reducedMotion()) {
        setShown(target);
        return;
      }
      setShown(Math.round(from + (target - from) * progress));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const visibility = () => {
      if (document.hidden) setShown(target);
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [target, duration]);

  return shown;
}

export function AnimatedNumber({ value }: { value: number }) {
  return <>{formatValue(useAnimatedNumber(value))}</>;
}
