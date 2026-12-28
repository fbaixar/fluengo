import { copy } from '../language/messages/lesson.ts';
import type { Lesson } from '@fluengo/contracts';
import type { MouseEvent } from 'react';
import { Link } from 'react-router';
// Embutida: a conexão pode ter caído depois que a lição abriu.
import celebrating from '../assets/flui-comemorando.webp?inline';
import { useSession } from '../data/session.tsx';
import { Flui } from '../ui/Flui.tsx';
import { Growth } from '../ui/Growth.tsx';
import { SyncNotice } from '../ui/SyncNotice.tsx';
import { Title } from '../ui/Title.tsx';
import { XpTag } from '../ui/XpTag.tsx';
import { Footer } from './Footer.tsx';

export const unsavedWarning = () => copy().oProgressoAindaNaoFoiGuardado;

interface Props {
  lesson: Lesson;
  saved: boolean;
  xp?: Promise<number | undefined> | undefined;
  courseHref: string;
  nextHref: string | undefined;
  guard: (act: () => void) => (event: MouseEvent) => void;
}

export function Completion({ lesson, saved, xp, courseHref, nextHref, guard }: Props) {
  const { source } = useSession();
  return (
    <>
      <main className="narrow activity enter">
        <div className="center finish">
          <XpTag xp={xp} />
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
          <SyncNotice
            done={source.signedIn ? copy().licaoEnviadaParaASuaConta : copy().licaoGuardada}
          />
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
