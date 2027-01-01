import { copy } from '../language/messages/lesson.ts';
import { useEffect, useId, useRef, useState } from 'react';
import { speak } from '../audio/voice.ts';
import { targetHtmlLang, targetLanguageName, type CourseLike } from '../language/course.ts';
import { Icon } from '../ui/Icon.tsx';

interface Props {
  text: string;
  course: CourseLike;
  label?: string;
  speaker?: string;
}

/** Botão de áudio; oferece a transcrição mesmo sem falha e avisa quando não dá para falar. */
export function Listen({ text, course, label = copy().ouvir, speaker }: Props) {
  const [state, setState] = useState<'idle' | 'playing' | 'failed'>('idle');
  const [showTranscript, setShowTranscript] = useState(false);
  const transcriptId = useId();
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
      <button
        type="button"
        className="link"
        aria-expanded={showTranscript}
        aria-controls={transcriptId}
        onClick={() => setShowTranscript((open) => !open)}
      >
        {showTranscript ? copy().ocultarTranscricao : copy().verTranscricao}
      </button>
      {showTranscript && (
        <p id={transcriptId} className="voice-transcript" lang={targetHtmlLang(course)}>
          {text}
        </p>
      )}
      {state === 'failed' && (
        <p className="voice-warning" role="alert">
          {copy().audioIndisponivel(targetLanguageName(course))}{' '}
          <span lang={targetHtmlLang(course)}>{text}</span>
        </p>
      )}
    </>
  );
}
