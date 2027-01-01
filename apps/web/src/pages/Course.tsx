import { courseTitle } from '../pages/levels.ts';
import { GuestInvite } from '../account/Invite.tsx';
import { copy } from '../language/messages/pages.ts';
import { copy as questionsCopy } from '../language/messages/questions.ts';
// A Trilha: a floresta do curso, com o filhote de quem estuda na lição atual.
import {
  courseIdSchema,
  lessonSessionSchema,
  type CourseDetail,
  type CourseId,
} from '@fluengo/contracts';
import { guestLessonIds } from '@fluengo/learning';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import type { Source } from '../data/source.ts';
import { useSynced } from '../data/useSync.ts';
import { Companion } from '../flui/Companion.tsx';
import { ForestMap } from '../forest/ForestMap.tsx';
import { ConsentCard } from '../privacy/Consent.tsx';
import { QuestionsDialog } from '../questions/QuestionsDialog.tsx';
import { guestStore } from '../storage/guest.ts';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { Title } from '../ui/Title.tsx';
import { CourseSwitch, useCourseAccess, WrongAudienceNotice } from './useCourse.tsx';

/** Progresso e filhote juntos. O que da conta não vier fica `undefined`. */
async function loadProgress(source: Source, id: CourseId) {
  const [done, flui] = await Promise.all([
    source.completedLessonIds(id).catch(() => undefined),
    source.flui().catch(() => undefined),
  ]);
  return { done, flui };
}

type ProgressData = Awaited<ReturnType<typeof loadProgress>>;

function Trail({
  detail,
  done,
  flui,
}: {
  detail: CourseDetail;
  done: string[];
  flui: ProgressData['flui'];
}) {
  const { source } = useSession();
  const navigate = useNavigate();
  const arrived = useLocation().key !== 'default';
  const course = detail.course.id;
  const [questionsOpen, setQuestionsOpen] = useState(false);
  // Referências estáveis: mudando a cada desenho, as cenas seriam refeitas na rolagem.
  const open = useCallback(
    (lessonId: string) => void navigate(`/curso/${course}/licao/${lessonId}`),
    [course, navigate],
  );
  const lockedLessonIds = useMemo(() => {
    if (source.signedIn) return undefined;
    const open = new Set(guestLessonIds(detail));
    return new Set(
      detail.units
        .flatMap((unit) => unit.lessons.map((lesson) => lesson.id))
        .filter((lessonId) => !open.has(lessonId)),
    );
  }, [detail, source.signedIn]);
  const stage = flui?.stage;
  const wearing = JSON.stringify(flui?.wearing ?? {});
  const companion = useMemo(
    () => stage && <Companion stage={stage} wearing={JSON.parse(wearing)} />,
    [stage, wearing],
  );
  /** A lição interrompida vale mais que a primeira que falta. */
  const interrupted = useMemo(
    () =>
      detail.units
        .flatMap((unit) => unit.lessons)
        .find((l) => lessonSessionSchema.safeParse(source.lessons.session(l.id)).success)?.id,
    [detail, source],
  );
  useEffect(() => {
    document.title = copy().trilhaFluengo;
    if (arrived) document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }, []);

  if (detail.units.length === 0) return <Title>{copy().aindaNaoHaLicoesNesteCurso}</Title>;
  const lessons = detail.units.flatMap((unit) => unit.lessons);
  const doubtLesson =
    lessons.find((item) => item.id === interrupted) ??
    lessons.find((item) => !done.includes(item.id)) ??
    lessons.at(-1);
  return (
    <>
      <GuestInvite />
      <ForestMap
        detail={detail}
        completedLessonIds={done}
        currentLessonId={interrupted}
        onOpenLesson={open}
        companion={companion}
        lockedLessonIds={lockedLessonIds}
      />
      <div className="after-forest">
        {doubtLesson && (
          <button type="button" className="link" onClick={() => setQuestionsOpen(true)}>
            {questionsCopy().duvidasDaLicao}
          </button>
        )}
        <Link className="link" to={`/nivel/${course}`}>
          {copy().jaSabeUmPoucoFazerO}
        </Link>
      </div>
      {questionsOpen && doubtLesson && (
        <QuestionsDialog
          lessonId={doubtLesson.id}
          lessonTitle={doubtLesson.title}
          onClose={() => setQuestionsOpen(false)}
        />
      )}
    </>
  );
}

function CourseContent({ detail, onNamed }: { detail: CourseDetail; onNamed: () => void }) {
  const { source } = useSession();
  const id = detail.course.id;
  const { resource, retry, refresh } = useResource(`course-content:${id}:${source.owner}`, () =>
    loadProgress(source, id),
  );
  useSynced(() => void refresh());
  /** O último que veio de cada curso e conta: uma falha não apaga o que já aparecia. */
  const kept = useRef<{ key: string; done?: string[]; flui?: ProgressData['flui'] }>({ key: '' });
  const data = resource.status === 'ready' ? resource.data : undefined;
  const key = `${id}:${source.owner}`;
  if (kept.current.key !== key) kept.current = { key };
  if (data?.done) kept.current.done = data.done;
  if (data?.flui) kept.current.flui = data.flui;
  useEffect(() => {
    guestStore.setCourse(id);
  }, [id]);
  return (
    <Page
      className="forest-page"
      onNamed={onNamed}
      action={<CourseSwitch course={id} title={courseTitle(detail.course)} />}
    >
      {resource.status === 'loading' ? (
        <Loading />
      ) : resource.status === 'failed' ? (
        <Failure kind={resource.kind} retry={retry} />
      ) : (
        <>
          {!data!.done && (
            <p className="banner" role="alert">
              {copy().naoDeuParaCarregarOSeu}{' '}
              <button type="button" className="link" onClick={() => void refresh()}>
                {copy().tentarDeNovo}
              </button>
            </p>
          )}
          {/* Só depois da primeira lição: antes disso a pessoa está experimentando. */}
          {Boolean(kept.current.done?.length) && <ConsentCard />}
          <Trail
            detail={detail}
            done={kept.current.done ?? []}
            flui={data!.flui ?? kept.current.flui}
          />
        </>
      )}
    </Page>
  );
}

export function Course() {
  const id = courseIdSchema.safeParse(useParams().courseId).data;
  const access = useCourseAccess(id);
  const [, setNamed] = useState(0);
  if (access.status === 'wrong' && id) {
    return (
      <Page className="forest-page" action={<CourseSwitch course={id} />}>
        <WrongAudienceNotice access={access} />
      </Page>
    );
  }
  if (access.status === 'ready') {
    return <CourseContent detail={access.detail} onNamed={() => setNamed((n) => n + 1)} />;
  }
  return (
    <Page className="forest-page" action={<CourseSwitch course={id} />}>
      {!id ? (
        <Failure kind="not-found" />
      ) : access.status === 'loading' ? (
        <Loading />
      ) : access.status === 'failed' ? (
        <Failure kind={access.kind} retry={access.retry} />
      ) : null}
    </Page>
  );
}
