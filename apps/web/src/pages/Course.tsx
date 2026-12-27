import { courseIdSchema, lessonSessionSchema, type CourseDetail } from '@fluengo/contracts';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { guestStore } from '../storage/guest.ts';
import { Flui } from '../ui/Flui.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { Title } from '../ui/Title.tsx';
import { LessonList } from './LessonList.tsx';
import { courseName, levelName } from './levels.ts';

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

function CourseHome({ detail }: { detail: CourseDetail }) {
  const done = guestStore.completedLessonIds();
  const picked = pickLesson(detail.units, done);
  return (
    <>
      <div className="row">
        <strong className="greeting">Oi, visitante!</strong>
        <span className="tag push">★ {guestStore.xp()} XP</span>
      </div>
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
  const { resource, retry } = useResource(`course:${id}`, () =>
    id ? api.course(id) : Promise.resolve(undefined),
  );
  useEffect(() => {
    if (id) guestStore.setCourse(id);
  }, [id]);
  return (
    <Page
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
        <CourseHome detail={resource.data!} />
      )}
    </Page>
  );
}
