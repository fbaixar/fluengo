import { copy } from '../language/messages/lesson.ts';
import { useEffect, useRef, useState } from 'react';
import { speak } from '../audio/voice.ts';
import { targetHtmlLang, targetLanguageName, type CourseLike } from '../language/course.ts';
import { Icon } from '../ui/Icon.tsx';

interface Props {
  text: string;
  course: CourseLike;
  label?: string;
  speaker?: string;
}

/** Botão de áudio; se não der para falar, avisa e mostra o texto. */
export function Listen({ text, course, label = copy().ouvir, speaker }: Props) {
  const [state, setState] = useState<'idle' | 'playing' | 'failed'>('idle');
  const cancel = useRef<() => void>(() => {});
  useEffect(() => () => cancel.current(), []);
  const play = () => {
    cancel.current();
    setState('playing');
    cancel.current = speak(text, course, (ok) => setState(ok ? 'idle' : 'failed'), { speaker });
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
          {copy().audioIndisponivel(targetLanguageName(course))}{' '}
          <span lang={targetHtmlLang(course)}>{text}</span>
        </p>
      )}
    </>
  );
}
