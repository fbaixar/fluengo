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
const themeEvent = 'fluengo-theme-change';

function preferredTheme(): Theme {
  const chosen = read('fluengo.theme');
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return systemDark()?.matches ? 'dark' : 'light';
}

/** Aplica o tema antes da primeira pintura e devolve qual ficou. */
export function applyTheme(): Theme {
  const theme = preferredTheme();
  document.documentElement.dataset.theme = theme;
  return theme;
}

export function useTheme() {
  const [chosen, setChosen] = useState<Theme | null>(() => {
    const value = read('fluengo.theme');
    return value === 'light' || value === 'dark' ? value : null;
  });
  const [system, setSystem] = useState(() => systemDark()?.matches ?? false);
  useEffect(() => {
    const query = systemDark();
    const updateSystem = () => setSystem(query?.matches ?? false);
    const syncChosen = () => {
      const value = read('fluengo.theme');
      setChosen(value === 'light' || value === 'dark' ? value : null);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'fluengo.theme' || event.key === null) syncChosen();
    };
    query?.addEventListener('change', updateSystem);
    window.addEventListener(themeEvent, syncChosen);
    window.addEventListener('storage', onStorage);
    return () => {
      query?.removeEventListener('change', updateSystem);
      window.removeEventListener(themeEvent, syncChosen);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const theme: Theme = chosen ?? (system ? 'dark' : 'light');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    save('fluengo.theme', next);
    setChosen(next);
    window.dispatchEvent(new Event(themeEvent));
  };
  return { theme, toggle };
}

let context: AudioContext | undefined;

export const effectsOn = () => read('fluengo.effects') === 'on';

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
