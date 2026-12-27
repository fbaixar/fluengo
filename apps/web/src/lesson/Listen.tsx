import type { CourseId } from '@fluengo/contracts';
import { useEffect, useRef, useState } from 'react';
import { speak } from '../audio/voice.ts';
import { language } from '../pages/levels.ts';
import { Icon } from '../ui/Icon.tsx';

interface Props {
  text: string;
  course: CourseId;
  label?: string;
}

/** Botão de áudio; se não der para falar, avisa e mostra o texto. */
export function Listen({ text, course, label = 'Ouvir' }: Props) {
  const [state, setState] = useState<'idle' | 'playing' | 'failed'>('idle');
  const cancel = useRef<() => void>(() => {});
  useEffect(() => () => cancel.current(), []);
  const play = () => {
    cancel.current();
    setState('playing');
    cancel.current = speak(text, course, (ok) => setState(ok ? 'idle' : 'failed'));
  };
  return (
    <>
      <button type="button" className="link" onClick={play}>
        <Icon name="voz" />
        {label}
        {state === 'playing' && (
          <span className="wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
      </button>
      {state === 'failed' && (
        <p className="voice-warning" role="alert">
          Não foi possível iniciar o áudio. Confira o volume de mídia e se há uma voz em{' '}
          {language[course]} instalada. Frase: <span lang={course}>{text}</span>
        </p>
      )}
    </>
  );
}
