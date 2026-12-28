import { courseIdSchema, type CourseId } from '@fluengo/contracts';
import { useParams } from 'react-router';
import { api, ApiFailure } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { LessonPlayer } from '../lesson/LessonPlayer.tsx';
import { guestStore } from '../storage/guest.ts';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';

/** O curso dá o idioma e as unidades; a lição precisa ser dele. */
async function load(courseId: CourseId | undefined, lessonId: string) {
  if (!courseId) throw new ApiFailure('not-found');
  const [detail, response] = await Promise.all([api.course(courseId), api.lesson(lessonId)]);
  const belongs = detail.units.some((unit) => unit.lessons.some((item) => item.id === lessonId));
  if (!belongs) throw new ApiFailure('not-found');
  const lessons = detail.units.flatMap((unit) => unit.lessons);
  const next = lessons[lessons.findIndex((item) => item.id === lessonId) + 1];
  if (next && typeof caches !== 'undefined') void api.lesson(next.id).catch(() => undefined);
  return { detail, ...response };
}

export function LessonPage() {
  const params = useParams();
  const courseId = courseIdSchema.safeParse(params.courseId).data;
  const lessonId = params.lessonId!;
  const { source } = useSession();
  const { resource, retry } = useResource(`lesson:${courseId}:${lessonId}`, () =>
    load(courseId, lessonId),
  );
  if (resource.status === 'ready') {
    return <LessonPlayer {...resource.data} store={guestStore} record={source} />;
  }
  return (
    <Page narrow nav={false} home={courseId ? `/curso/${courseId}` : '/'}>
      {resource.status === 'loading' ? <Loading /> : <Failure kind={resource.kind} retry={retry} />}
    </Page>
  );
}
