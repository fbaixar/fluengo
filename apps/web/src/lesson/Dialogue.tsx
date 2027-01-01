import { copy } from '../language/messages/lesson.ts';
import type { Step } from '@fluengo/contracts';
import { Fragment, useEffect, useRef, useState } from 'react';
import { fetchTimings, timingsName, type WordTimings } from '../audio/recorded.ts';
import { speak } from '../audio/voice.ts';
import {
  audienceHtmlLang,
  courseTargetLocale,
  targetHtmlLang,
  type CourseLike,
} from '../language/course.ts';
import { Icon } from '../ui/Icon.tsx';
import { Listen } from './Listen.tsx';

type Line = Extract<Step, { type: 'dialogue' }>['lines'][number];

interface Props {
  lines: readonly Line[];
  course: CourseLike;
}

/** Diálogo com o áudio gravado; o modo karaokê só aparece quando todas as falas têm tempos. */
export function Dialogue({ lines, course }: Props) {
  const targetLang = targetHtmlLang(course);
  const audienceLang = audienceHtmlLang(course);
  const [timings, setTimings] = useState<WordTimings[]>();
  const [playing, setPlaying] = useState(false);
  /** A conversa já tocou até o fim: o botão passa a oferecer repetir. */
  const [heard, setHeard] = useState(false);
  const [active, setActive] = useState<{ line: number; word: number }>();
  const run = useRef(0);
  const cancel = useRef<() => void>(() => {});
  const current = useRef(-1);
  const lineEls = useRef<(HTMLDivElement | null)[]>([]);

  const halt = () => {
    run.current++;
    cancel.current();
    cancel.current = () => {};
    current.current = -1;
  };

  useEffect(() => halt, []);

  useEffect(() => {
    setHeard(false);
    if (!lines.length) {
      setTimings(undefined);
      return;
    }
    const controller = new AbortController();
    let alive = true;
    const locale = courseTargetLocale(course);
    Promise.all(
      lines.map((line) => {
        const words = line.target.split(' ').length;
        const url = `/audio/${locale}/${timingsName(line.target, line.speaker)}`;
        return fetchTimings(url, words, controller.signal);
      }),
    ).then((all) => {
      if (!alive) return;
      setTimings(
        all.every((item): item is WordTimings => item !== undefined)
          ? (all as WordTimings[])
          : undefined,
      );
    });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [lines, course]);

  const activeLine = active?.line;
  useEffect(() => {
    if (activeLine === undefined) return;
    lineEls.current[activeLine]?.scrollIntoView?.({
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [activeLine]);

  const finish = () => {
    current.current = -1;
    cancel.current = () => {};
    setPlaying(false);
    setActive(undefined);
  };

  const stop = () => {
    halt();
    setPlaying(false);
    setActive(undefined);
  };

  const play = () => {
    if (playing) return stop();
    if (!timings) return;
    halt();
    const mine = run.current;
    let lineNow = -1;
    setPlaying(true);

    const next = (index: number) => {
      if (mine !== run.current) return;
      lineNow = index;
      current.current = index;
      const line = lines[index]!;
      const times = timings[index]!;
      setActive({ line: index, word: -1 });
      const stopThis = speak(
        line.target,
        course,
        (spoken, interrupted) => {
          if (mine !== run.current) return;
          if (interrupted || !spoken) return finish();
          if (index + 1 < lines.length) return next(index + 1);
          setHeard(true);
          finish();
        },
        {
          speaker: line.speaker,
          onTime: (seconds) => {
            if (mine !== run.current || lineNow !== index) return;
            let word = -1;
            for (let i = 0; i < times.length; i++) {
              if (seconds >= times[i]![0]) word = i;
            }
            setActive({ line: index, word });
          },
        },
      );
      // A fala pode terminar antes de `speak` devolver o cancelamento.
      if (lineNow === index) cancel.current = stopThis;
    };
    next(0);
  };

  return (
    <>
      <p>{copy().toqueEmUmaFalaParaVer}</p>
      {timings && (
        <button type="button" className="btn chat-audio" onClick={play}>
          <Icon name={playing ? 'mudo' : 'voz'} />
          {playing ? copy().parar : heard ? copy().repetirConversa : copy().ouvirConversa}
        </button>
      )}
      <div className="chat">
        {lines.map((line, index) => {
          const isLine = active?.line === index;
          const word = isLine ? active.word : -1;
          const words = timings ? line.target.split(' ') : undefined;
          return (
            <div
              className={isLine ? 'line current' : 'line'}
              key={index}
              ref={(node) => {
                lineEls.current[index] = node;
              }}
            >
              <span className="initial" aria-hidden="true">
                {line.speaker[0]}
              </span>
              <div className="message">
                <strong>{line.speaker}</strong>
                <details>
                  <summary>
                    {words ? (
                      <span lang={targetLang}>
                        {words.map((text, at) => (
                          <Fragment key={at}>
                            <span
                              className={
                                at < word ? 'word said' : at === word ? 'word current' : 'word'
                              }
                            >
                              {text}
                            </span>
                            {at < words.length - 1 ? ' ' : ''}
                          </Fragment>
                        ))}
                      </span>
                    ) : (
                      <span lang={targetLang}>{line.target}</span>
                    )}
                  </summary>
                  <p lang={audienceLang}>{line.pt}</p>
                </details>
                <Listen
                  text={line.target}
                  speaker={line.speaker}
                  course={course}
                  label={copy().ouvirPessoa(line.speaker)}
                />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
