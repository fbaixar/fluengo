// Tema e efeitos. O tema segue o sistema até a pessoa escolher outro.
import { useEffect, useState } from 'react';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sem armazenamento, a escolha vale só nesta página.
  }
}

const systemDark = () =>
  typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : undefined;

export type Theme = 'light' | 'dark';

export function useTheme() {
  const [chosen, setChosen] = useState(() => read('fluengo.theme') as Theme | null);
  const [system, setSystem] = useState(() => systemDark()?.matches ?? false);
  useEffect(() => {
    const query = systemDark();
    const update = () => setSystem(query!.matches);
    query?.addEventListener('change', update);
    return () => query?.removeEventListener('change', update);
  }, []);
  const theme: Theme = chosen ?? (system ? 'dark' : 'light');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    save('fluengo.theme', next);
    setChosen(next);
  };
  return { theme, toggle };
}

let context: AudioContext | undefined;

/** Efeitos sonoros e vibração: desligados até a pessoa ligar. */
export function playEffect(kind: 'win' | 'soft') {
  if (read('fluengo.effects') !== 'on' || document.hidden) return;
  const win = kind === 'win';
  navigator.vibrate?.(win ? 24 : 10);
  if (!window.AudioContext) return;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.setValueAtTime(win ? 590 : 360, now);
  oscillator.frequency.exponentialRampToValueAtTime(win ? 940 : 420, now + 0.08);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.15);
}

export function useEffects() {
  const [on, setOn] = useState(() => read('fluengo.effects') === 'on');
  const toggle = () => {
    save('fluengo.effects', on ? 'off' : 'on');
    setOn(!on);
    playEffect('soft');
  };
  return { on, toggle };
}
