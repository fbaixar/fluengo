import { useEffect, useRef, useState } from 'react';
import type { CourseLike } from '../language/course.ts';

/** Mesma assinatura do serviço de voz do site: `done(false)` quando não há como falar. */
export type Speak = (
  text: string,
  course: CourseLike,
  done: (spoken: boolean, interrupted?: boolean) => void,
  options?: { speaker?: string },
) => () => void;

export interface Line {
  text: string;
  speaker: string;
}

/** Fala uma sequência de textos, um depois do outro; só uma sequência toca por vez. */
export function useNarration(speak: Speak, course: CourseLike) {
  const [playing, setPlaying] = useState<string>();
  const [failed, setFailed] = useState<{ key: string; text: string }>();
  const cancel = useRef(() => {});
  const run = useRef(0);

  const halt = () => {
    run.current++;
    cancel.current();
    cancel.current = () => {};
  };
  useEffect(() => halt, []);

  const stop = () => {
    halt();
    setPlaying(undefined);
  };

  const play = (key: string, lines: readonly Line[]) => {
    halt();
    const mine = run.current;
    let current = 0;
    setFailed(undefined);
    setPlaying(key);
    const next = (index: number) => {
      current = index;
      const { text, speaker } = lines[index]!;
      const stopThis = speak(
        text,
        course,
        (ok, interrupted) => {
          if (mine !== run.current) return;
          if (ok && !interrupted && index + 1 < lines.length) return next(index + 1);
          setPlaying(undefined);
          if (!ok) setFailed({ key, text });
        },
        { speaker },
      );
      // `done` pode vir na hora, e então quem vale é o cancelamento da fala seguinte.
      if (current === index) cancel.current = stopThis;
    };
    next(0);
  };

  return { playing, failed, play, stop };
}
