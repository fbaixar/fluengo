import { courseTitle } from '../pages/levels.ts';
import { copy } from '../language/messages/lesson.ts';
// Uma lição do começo ao fim. As regras (pista, explicação, reforço, retomada) são de learning;
// o que é feito vai para a fonte de quem estuda; a lição em andamento fica no aparelho.
import type { Answer, CourseDetail, Lesson } from '@fluengo/contracts';
import { audienceHtmlLang } from '../language/course.ts';
import {
  currentStep,
  gradeStep,
  resumeSession,
  sessionProgress,
  submit,
  type Feedback,
} from '@fluengo/learning';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { guestSource, type Source } from '../data/source.ts';
import type { GuestStore } from '../storage/guest.ts';
import { HeaderControls } from '../ui/HeaderControls.tsx';
import { Icon } from '../ui/Icon.tsx';
import { playEffect } from '../ui/preferences.ts';
import { useOnline } from '../ui/useOnline.ts';
import { Completion, unsavedWarning } from './Completion.tsx';
import { FeedbackScreen } from './FeedbackScreen.tsx';
import { useTapGuard } from './Footer.tsx';
import { StepScreen } from './StepScreen.tsx';

interface Props {
  lesson: Lesson;
  version: string;
  detail: CourseDetail;
  store: GuestStore;
  /** Para onde vão respostas e conclusão; sem ela, o registro do visitante. */
  record?: Pick<Source, 'recordAnswer' | 'completeLesson' | 'lessons'>;
}

export function LessonPlayer({
  lesson,
  version,
  detail,
  store,
  record = guestSource(store),
}: Props) {
  const course = detail.course.id;
  const courseInfo = detail.course;
  const [session, setSession] = useState(() =>
    resumeSession(lesson, version, record.lessons.session(lesson.id)),
  );
  const [feedback, setFeedback] = useState<{ stepId: string; kind: Feedback }>();
  const [reward, setReward] = useState<{ xpAwarded?: number; saved: boolean }>();
  /** Muda a cada tela: recomeça o passo e leva o foco ao título. */
  const [screen, setScreen] = useState(0);
  const arrived = useLocation().key !== 'default';
  const guard = useTapGuard();
  const online = useOnline();

  const step = feedback
    ? lesson.steps.find((item) => item.id === feedback.stepId)
    : currentStep(lesson, session);
  const { done, total } = sessionProgress(lesson, session);
  const reviewing = step && (session.records[step.id]?.returns ?? 0) > 0;

  function answer(given?: Answer) {
    if (!step) return;
    const grade = given ? gradeStep(step, given, course) : 'seen';
    const next = submit(lesson, session, step.id, grade);
    if (next.feedback === 'ignored') return;
    if (given) {
      record.recordAnswer({
        lessonId: lesson.id,
        lessonVersion: version,
        stepId: step.id,
        answer: given,
      });
    }
    if (next.session.queue.length === 0) {
      // Registra já: sair na última correção não perde a conclusão.
      const units = detail.units.map((unit) => ({
        id: unit.id,
        course: unit.course,
        lessons: unit.lessons.map((item) => item.id),
      }));
      setReward(
        record.completeLesson({
          course,
          units,
          lessonId: lesson.id,
          lessonVersion: version,
          vocabulary: lesson.vocabulary,
        }),
      );
      record.lessons.clearSession(lesson.id);
    } else record.lessons.saveSession(next.session);
    setSession(next.session);
    if (next.feedback === 'seen' || next.feedback === 'skipped') setScreen((n) => n + 1);
    else {
      playEffect(next.feedback === 'correct' || next.feedback === 'accent' ? 'win' : 'soft');
      setFeedback({ stepId: step.id, kind: next.feedback });
    }
  }

  const proceed = () => {
    setFeedback(undefined);
    setScreen((n) => n + 1);
  };

  const courseHref = `/curso/${course}`;
  const lessons = detail.units.flatMap((unit) => unit.lessons);
  const following = lessons[lessons.findIndex((item) => item.id === lesson.id) + 1];
  const kicker = (
    <small lang={audienceHtmlLang(detail.course)}>
      {courseTitle(detail.course)} · {lesson.title}
    </small>
  );
  const finished = !feedback && !step;
  // Lido a cada tela: a gravação que falhou acabou de redesenhar a lição.
  const saved = store.saved();
  // Com conta, a conclusão vai para a fila de envio, que pode não ter conseguido gravar.
  const accountSaved = reward && reward.xpAwarded === undefined ? reward.saved : true;

  return (
    <>
      <header>
        <div className="bar lesson">
          <Link to={courseHref} aria-label={copy().sairERetomarDepois}>
            <Icon name="close" />
          </Link>
          <progress aria-label={copy().passosConcluidosDaLicao} max={total} value={done} />
          <strong>{reviewing ? copy().reforco : `${done} / ${total}`}</strong>
          <HeaderControls />
        </div>
      </header>
      {!saved
        ? // Na conclusão o aviso já está na própria tela.
          !finished && (
            <p className="banner" role="alert">
              {unsavedWarning()}
            </p>
          )
        : !online && (
            <p className="banner" role="status">
              {copy().semConexaoALicaoContinuaE}
            </p>
          )}
      {finished ? (
        <Completion
          lesson={lesson}
          xp={reward ? reward.xpAwarded : 0}
          saved={saved && accountSaved}
          courseHref={courseHref}
          nextHref={following && `${courseHref}/licao/${following.id}`}
          guard={guard}
        />
      ) : feedback ? (
        <FeedbackScreen
          key={screen}
          step={step!}
          course={courseInfo}
          feedback={feedback.kind}
          kicker={kicker}
          guard={guard}
          onNext={proceed}
        />
      ) : (
        <StepScreen
          key={screen}
          step={step!}
          course={courseInfo}
          kicker={kicker}
          focus={screen > 0 || arrived}
          guard={guard}
          onDone={answer}
        />
      )}
    </>
  );
}
