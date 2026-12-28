// A Trilha: a floresta do curso, com o filhote de quem estuda na lição atual.
import { courseIdSchema, lessonSessionSchema, type CourseId } from '@fluengo/contracts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { api } from '../api/client.ts';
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
import { CourseSwitch } from './useCourse.tsx';

/** Curso, progresso e filhote juntos. O que da conta não vier fica `undefined`. */
async function load(source: Source, id: CourseId) {
  const [detail, done, flui] = await Promise.all([
    api.course(id),
    source.completedLessonIds(id).catch(() => undefined),
    source.flui().catch(() => undefined),
  ]);
  return { detail, done, flui };
}

type Data = Awaited<ReturnType<typeof load>>;

function Trail({ detail, done, flui }: Data & { done: string[] }) {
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
        .find((l) => lessonSessionSchema.safeParse(source.lessons.session(l.id)).success)?.id,
    [detail, source],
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

export function Course() {
  const id = courseIdSchema.safeParse(useParams().courseId).data;
  const { source } = useSession();
  const [, setNamed] = useState(0);
  const { resource, retry, refresh } = useResource(`course:${id}:${source.owner}`, () =>
    id ? load(source, id) : Promise.resolve(undefined),
  );
  useSynced(() => void refresh());
  /** O último que veio de cada curso e conta: uma falha não apaga o que já aparecia. */
  const kept = useRef<{ key: string; done?: string[]; flui?: Data['flui'] }>({ key: '' });
  const data = resource.status === 'ready' ? resource.data : undefined;
  const key = `${id}:${source.owner}`;
  if (kept.current.key !== key) kept.current = { key };
  if (data?.done) kept.current.done = data.done;
  if (data?.flui) kept.current.flui = data.flui;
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
        <>
          {!data!.done && (
            <p className="banner" role="alert">
              Não deu para carregar o seu progresso.{' '}
              <button type="button" className="link" onClick={() => void refresh()}>
                Tentar de novo
              </button>
            </p>
          )}
          <Trail
            detail={data!.detail}
            done={kept.current.done ?? []}
            flui={data!.flui ?? kept.current.flui}
          />
        </>
      )}
    </Page>
  );
}
