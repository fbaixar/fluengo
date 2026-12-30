import { courseIdSchema, type CourseDetail } from '@fluengo/contracts';
import { guestLessonIds } from '@fluengo/learning';
import { Navigate, useParams } from 'react-router';
import { Invite } from '../account/Invite.tsx';
import { api, ApiFailure } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { courseIdFromPrefix } from '../language/course.ts';
import { LessonPlayer } from '../lesson/LessonPlayer.tsx';
import { guestStore } from '../storage/guest.ts';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { useCourseAccess, WrongAudienceNotice } from './useCourse.tsx';

/** A lição só é buscada depois de confirmar que o curso é do público atual e que ela é dele. */
async function loadLesson(detail: CourseDetail, lessonId: string) {
  const belongs = detail.units.some((unit) => unit.lessons.some((item) => item.id === lessonId));
  if (!belongs) throw new ApiFailure('not-found');
  const response = await api.lesson(lessonId);
  return { detail, ...response };
}

function LessonContent({ detail, lessonId }: { detail: CourseDetail; lessonId: string }) {
  const { source } = useSession();
  const { resource, retry } = useResource(`lesson:${detail.course.id}:${lessonId}`, () =>
    loadLesson(detail, lessonId),
  );
  if (resource.status === 'ready') {
    return <LessonPlayer {...resource.data} store={guestStore} record={source} />;
  }
  return (
    <Page narrow nav={false} home={`/curso/${detail.course.id}`}>
      {resource.status === 'loading' ? <Loading /> : <Failure kind={resource.kind} retry={retry} />}
    </Page>
  );
}

/** Lição do curso, fora das que se faz sem conta. A que não existe segue para o aviso de sempre. */
const closedToGuest = (detail: CourseDetail, lessonId: string) =>
  !guestLessonIds(detail).includes(lessonId) &&
  detail.units.some((unit) => unit.lessons.some((item) => item.id === lessonId));

export function LessonPage() {
  const { source } = useSession();
  const params = useParams();
  const courseId = courseIdSchema.safeParse(params.courseId).data;
  const lessonId = params.lessonId!;
  const access = useCourseAccess(courseId);
  if (access.status === 'ready' && !source.signedIn && closedToGuest(access.detail, lessonId)) {
    return <Invite to="lesson" back={`/curso/${access.detail.course.id}`} />;
  }
  if (access.status === 'ready') {
    return <LessonContent detail={access.detail} lessonId={lessonId} />;
  }
  return (
    <Page narrow nav={false} home={courseId ? `/curso/${courseId}` : '/'}>
      {!courseId ? (
        <Failure kind="not-found" />
      ) : access.status === 'loading' ? (
        <Loading />
      ) : access.status === 'failed' ? (
        <Failure kind={access.kind} retry={access.retry} />
      ) : access.status === 'wrong' ? (
        <WrongAudienceNotice access={access} />
      ) : null}
    </Page>
  );
}

/** Link curto `/licao/:lessonId`: o prefixo do id leva ao curso, que decide o público. */
export function LessonAliasPage() {
  const lessonId = useParams().lessonId!;
  const courseId = courseIdFromPrefix(lessonId);
  if (!courseId) {
    return (
      <Page narrow nav={false}>
        <Failure kind="not-found" />
      </Page>
    );
  }
  return <Navigate to={`/curso/${courseId}/licao/${lessonId}`} replace />;
}
