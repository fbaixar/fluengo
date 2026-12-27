import { courseIdSchema, lessonSessionSchema, type CourseDetail } from '@fluengo/contracts';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import type { Source } from '../data/source.ts';
import { Companion } from '../flui/Companion.tsx';
import { guestStore } from '../storage/guest.ts';
import { Flui } from '../ui/Flui.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { Title } from '../ui/Title.tsx';
import { LessonList } from './LessonList.tsx';
import { courseName, levelName } from './levels.ts';
import { UnsentNotice } from './UnsentNotice.tsx';

/** A lição interrompida; senão a primeira que falta; senão a primeira, para praticar. */
function pickLesson(units: CourseDetail['units'], done: readonly string[]) {
  const all = units.flatMap((unit) => unit.lessons.map((lesson) => ({ unit, lesson })));
  const saved = all.flatMap((item) => {
    const session = lessonSessionSchema.safeParse(guestStore.session(item.lesson.id)).data;
    return session ? [{ ...item, session }] : [];
  })[0];
  if (saved) return { ...saved, label: 'Retomar lição' };
  const next = all.find(({ lesson }) => !done.includes(lesson.id));
  if (next) return { ...next, session: undefined, label: 'Começar lição' };
  return all[0] && { ...all[0], session: undefined, label: 'Praticar de novo' };
}

/** Curso, progresso e filhote juntos. Se o progresso da conta falhar, a trilha abre sem ele. */
async function load(source: Source, id: ReturnType<typeof courseIdSchema.parse>) {
  const [detail, done, xp, flui] = await Promise.all([
    api.course(id),
    source.completedLessonIds(id).catch(() => []),
    source.xp(id).catch(() => undefined),
    source.flui().catch(() => undefined),
  ]);
  return { detail, done, xp, flui };
}

function CourseHome({ detail, done, xp, flui }: Awaited<ReturnType<typeof load>>) {
  const { source } = useSession();
  const picked = pickLesson(detail.units, done);
  return (
    <>
      <div className="row">
        <strong className="greeting">{source.signedIn ? 'Oi!' : 'Oi, visitante!'}</strong>
        {xp !== undefined && <span className="tag push">★ {xp} XP</span>}
      </div>
      {source.signedIn && <UnsentNotice />}
      {flui && (
        <Link className="home-flui" to="/ninho">
          <Companion stage={flui.stage} wearing={flui.wearing} />
          <span>{flui.stage === 'ovo' ? 'Ovo do Flui' : flui.displayName}</span>
          <Icon name="arrow" />
        </Link>
      )}
      {picked ? (
        <section className="journey">
          <small>
            {levelName[picked.unit.level]} · Unidade {picked.unit.order}
          </small>
          <Title>{picked.unit.title}</Title>
          <div className="row">
            <Flui pose="lendo" />
            <div>
              <h2>{picked.lesson.title}</h2>
              <p>
                Lição {picked.lesson.order} de {picked.unit.lessons.length} ·{' '}
                {picked.lesson.minutes} min
              </p>
              {picked.session && <strong>Você parou no meio.</strong>}
            </div>
          </div>
          <Link className="btn primary" to={`/curso/${detail.course.id}/licao/${picked.lesson.id}`}>
            {picked.label}
            <Icon name="arrow" />
          </Link>
        </section>
      ) : (
        <Title>Ainda não há lições neste curso</Title>
      )}
      <Link className="link" to={`/nivel/${detail.course.id}`}>
        Já sabe um pouco? Fazer o teste de nível
      </Link>
      {/* A floresta (tarefa 027) entra no lugar da lista e recebe o filhote em `companion`. */}
      <LessonList
        courseId={detail.course.id}
        units={detail.units}
        completedIds={done}
        currentId={picked?.lesson.id}
      />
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
      onNamed={() => {
        setNamed((n) => n + 1);
        void refresh();
      }}
      action={
        <Link className="link" to="/idiomas">
          {id ? courseName[id] : 'Idioma'}
          <Icon name="down" />
          <span className="sr-only">, trocar idioma</span>
        </Link>
      }
    >
      {!id ? (
        <Failure kind="not-found" />
      ) : resource.status === 'loading' ? (
        <Loading />
      ) : resource.status === 'failed' ? (
        <Failure kind={resource.kind} retry={retry} />
      ) : (
        <CourseHome {...resource.data!} />
      )}
    </Page>
  );
}
