// A Trilha: a floresta do curso, com o filhote de quem estuda na lição atual.
import { courseIdSchema, lessonSessionSchema, type CourseId } from '@fluengo/contracts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import type { Source } from '../data/source.ts';
import { Companion } from '../flui/Companion.tsx';
import { ForestMap } from '../forest/ForestMap.tsx';
import { guestStore } from '../storage/guest.ts';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { Title } from '../ui/Title.tsx';
import { CourseSwitch } from './useCourse.tsx';
import { UnsentNotice } from './UnsentNotice.tsx';

/** Curso, progresso e filhote juntos. Se o progresso da conta falhar, a trilha abre sem ele. */
async function load(source: Source, id: CourseId) {
  const [detail, done, flui] = await Promise.all([
    api.course(id),
    source.completedLessonIds(id).catch((): string[] => []),
    source.flui().catch(() => undefined),
  ]);
  return { detail, done, flui };
}

function Trail({ detail, done, flui }: Awaited<ReturnType<typeof load>>) {
  const { source } = useSession();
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
        {source.signedIn && <UnsentNotice />}
        <Link className="link" to={`/nivel/${course}`}>
          Já sabe um pouco? Fazer o teste de nível
        </Link>
      </div>
    </>
  );
}

export function Course() {
  const id = courseIdSchema.safeParse(useParams().courseId).data;
  const { source } = useSession();
  const [, setNamed] = useState(0);
  const { resource, retry, refresh } = useResource(`course:${id}:${source.owner}`, () =>
    id ? load(source, id) : Promise.resolve(undefined),
  );
  useEffect(() => {
    if (id) guestStore.setCourse(id);
  }, [id]);
  return (
    <Page
      className="forest-page"
      onNamed={() => {
        setNamed((n) => n + 1);
        void refresh();
      }}
      action={<CourseSwitch course={id} />}
    >
      {!id ? (
        <Failure kind="not-found" />
      ) : resource.status === 'loading' ? (
        <Loading />
      ) : resource.status === 'failed' ? (
        <Failure kind={resource.kind} retry={retry} />
      ) : (
        <Trail {...resource.data!} />
      )}
    </Page>
  );
}
