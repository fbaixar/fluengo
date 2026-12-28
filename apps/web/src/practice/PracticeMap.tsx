import type { CourseId } from '@fluengo/contracts';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { PracticeScene, type PracticeExtraSpot } from './PracticeScene.tsx';

/** A clareira de prática lê a fila do dia que a fonte do curso já oferece. */
export function PracticeMap({
  course,
  extraSpot,
}: {
  course: CourseId;
  extraSpot?: PracticeExtraSpot | undefined;
}) {
  const { source } = useSession();
  const { resource } = useResource(`practice:${source.owner}:${course}`, () =>
    source.reviewQueue(course),
  );
  const due = resource.status === 'ready' ? resource.data.length : 0;
  return <PracticeScene course={course} due={due} extraSpot={extraSpot} />;
}
