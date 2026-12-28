import { copy } from '../language/messages/lesson.ts';
import type { Lesson } from '@fluengo/contracts';
import { useEffect, useState, type MouseEvent } from 'react';
import { Link } from 'react-router';
// Embutida: a conexão pode ter caído depois que a lição abriu.
import celebrating from '../assets/flui-comemorando.webp?inline';
import { Flui } from '../ui/Flui.tsx';
import { Growth } from '../ui/Growth.tsx';
import { reducedMotion } from '../ui/motion.ts';
import { SyncNotice } from '../ui/SyncNotice.tsx';
import { Title } from '../ui/Title.tsx';
import { Footer } from './Footer.tsx';

export const unsavedWarning = () => copy().oProgressoAindaNaoFoiGuardado;

/** O contador sobe com o quadro; o leitor de tela já recebe o total no rótulo. */
function useCount(total: number) {
  const still = reducedMotion() || typeof requestAnimationFrame !== 'function';
  const [value, setValue] = useState(still ? total : 0);
  useEffect(() => {
    if (still) return;
    let frame = 0;
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      const next = document.hidden ? total : Math.min(total, ((now - start) / 720) * total);
      setValue(Math.floor(next));
      if (next < total) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [total, still]);
  return value;
}

interface Props {
  lesson: Lesson;
  /** Ausente com conta: quem calcula o XP é o servidor. */
  xp: number | undefined;
  saved: boolean;
  courseHref: string;
  nextHref: string | undefined;
  guard: (act: () => void) => (event: MouseEvent) => void;
}

export function Completion({ lesson, xp, saved, courseHref, nextHref, guard }: Props) {
  const shown = useCount(xp ?? 0);
  return (
    <>
      <main className="narrow activity enter">
        <div className="center finish">
          {xp !== undefined && (
            <span className="tag" role="img" aria-label={copy().xpGanho(xp)}>
              +{shown} XP
            </span>
          )}
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: 22 }, (_, i) => (
              <i
                key={i}
                style={
                  {
                    left: `${3 + ((i * 37) % 93)}%`,
                    animationDelay: `${(i % 7) * 65}ms`,
                    '--tilt': `${(i % 2 ? -1 : 1) * (60 + i * 15)}deg`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
          <Flui pose="comemorando" src={celebrating} />
          <div className="path" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          <Title focus>{copy().licaoConcluida}</Title>
          <p>{lesson.goal}</p>
          {xp === undefined && <SyncNotice done={copy().licaoEnviadaParaASuaConta} />}
          {!saved && <p role="alert">{unsavedWarning()}</p>}
        </div>
      </main>
      <Footer>
        {nextHref && (
          <Link className="link" to={courseHref} onClick={guard(() => {})}>
            {copy().voltarAoCurso}
          </Link>
        )}
        <Link className="btn primary" to={nextHref ?? courseHref} onClick={guard(() => {})}>
          {nextHref ? copy().proximaLicao : copy().voltarAoCurso}
        </Link>
      </Footer>
      <Growth />
    </>
  );
}
