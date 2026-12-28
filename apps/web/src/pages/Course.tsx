// A Trilha: a floresta do curso, com o filhote de quem estuda na lição atual.
import {
  courseIdSchema,
  lessonSessionSchema,
  type CourseDetail,
  type CourseId,
} from '@fluengo/contracts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import type { Source } from '../data/source.ts';
import { useSynced } from '../data/useSync.ts';
import { Companion } from '../flui/Companion.tsx';
import { ForestMap } from '../forest/ForestMap.tsx';
import { guestStore } from '../storage/guest.ts';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { Title } from '../ui/Title.tsx';
import { CourseSwitch, useCourseAccess, WrongAudienceNotice } from './useCourse.tsx';

async function loadProgress(source: Source, id: CourseId) {
  const [done, flui] = await Promise.all([
    source.completedLessonIds(id).catch((): string[] => []),
    source.flui().catch(() => undefined),
  ]);
  return { done, flui };
}

function Trail({
  detail,
  done,
  flui,
}: {
  detail: CourseDetail;
  done: string[];
  flui: Awaited<ReturnType<typeof loadProgress>>['flui'];
}) {
  const navigate = useNavigate();
  const arrived = useLocation().key !== 'default';
  const course = detail.course.id;
  // Referências estáveis: mudando a cada desenho, as cenas seriam refeitas na rolagem.
  const open = useCallback(
    (lessonId: string) => void navigate(`/curso/${course}/licao/${lessonId}`),
    [course, navigate],
  );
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
        .find((l) => lessonSessionSchema.safeParse(guestStore.session(l.id)).success)?.id,
    [detail],
  );
  useEffect(() => {
    document.title = 'Trilha · Fluengo';
    if (arrived) document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }, []);

  if (detail.units.length === 0) return <Title>Ainda não há lições neste curso</Title>;
  return (
    <>
      <ForestMap
        detail={detail}
        completedLessonIds={done}
        currentLessonId={interrupted}
        onOpenLesson={open}
        companion={companion}
      />
      <div className="after-forest">
        <Link className="link" to={`/nivel/${course}`}>
          Já sabe um pouco? Fazer o teste de nível
        </Link>
      </div>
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
  useEffect(() => {
    guestStore.setCourse(id);
  }, [id]);
  return (
    <Page
      className="forest-page"
      onNamed={onNamed}
      action={<CourseSwitch course={id} title={detail.course.title} />}
    >
      {resource.status === 'loading' ? (
        <Loading />
      ) : resource.status === 'failed' ? (
        <Failure kind={resource.kind} retry={retry} />
      ) : (
        <Trail detail={detail} done={resource.data.done} flui={resource.data.flui} />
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
