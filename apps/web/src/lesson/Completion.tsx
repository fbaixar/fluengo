import { copy } from '../language/messages/lesson.ts';
import { copy as questionsCopy } from '../language/messages/questions.ts';
import type { Lesson } from '@fluengo/contracts';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { QuestionsDialog } from '../questions/QuestionsDialog.tsx';
// Embutida: a conexão pode ter caído depois que a lição abriu.
import celebrating from '../assets/flui-comemorando.webp?inline';
import { useSession } from '../data/session.tsx';
import { Flui } from '../ui/Flui.tsx';
import { Growth } from '../ui/Growth.tsx';
import { SyncNotice } from '../ui/SyncNotice.tsx';
import { Title } from '../ui/Title.tsx';
import { XpTag } from '../ui/XpTag.tsx';
import { shareAchievement } from './share.ts';
import { timeZone } from '../storage/guest.ts';
import { localDay, type lessonResult } from '@fluengo/learning';
import { Footer } from './Footer.tsx';

export const unsavedWarning = () => copy().oProgressoAindaNaoFoiGuardado;

interface Props {
  lesson: Lesson;
  courseLabel: string;
  result: ReturnType<typeof lessonResult>;
  saved: boolean;
  xp?: Promise<number | undefined> | undefined;
  courseHref: string;
  nextHref: string | undefined;
  guard: (act: () => void) => (event: MouseEvent) => void;
  /** Botão de avisar um erro da lição inteira. */
  report?: ReactNode;
}

export function Completion({
  courseLabel,
  result,
  lesson,
  saved,
  xp,
  courseHref,
  nextHref,
  guard,
  report,
}: Props) {
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);
  async function share() {
    setSharing(true);
    setFailed(false);
    try {
      const accuracy =
        result.firstTry + result.corrected + result.missed
          ? Math.round(result.accuracy * 100)
          : undefined;
      await shareAchievement(
        lesson.title,
        courseLabel,
        xp,
        accuracy,
        source.shareStreak(localDay(new Date().toISOString(), timeZone())).catch(() => undefined),
      );
    } catch {
      setFailed(true);
    } finally {
      setSharing(false);
    }
  }
  const { source } = useSession();
  const [questionsOpen, setQuestionsOpen] = useState(false);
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
          <div className="finish-stars" aria-hidden="true">
            <span>&#9733;</span>
            <b>&#10003;</b>
            <span>&#9733;</span>
          </div>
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
          <button type="button" className="btn" disabled={sharing} onClick={() => void share()}>
            {copy().shareCard}
          </button>
          {failed && <p role="alert">{copy().shareFailed}</p>}
          <button type="button" className="link" onClick={() => setQuestionsOpen(true)}>
            {questionsCopy().duvidasDaLicao}
          </button>
          {report && <div className="report-slot">{report}</div>}
        </div>
      </main>
      {questionsOpen && (
        <QuestionsDialog
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          onClose={() => setQuestionsOpen(false)}
        />
      )}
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
