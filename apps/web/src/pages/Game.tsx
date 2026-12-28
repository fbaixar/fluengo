import { copy } from '../language/messages/pages.ts';
import type { CourseDetail, CourseId } from '@fluengo/contracts';
import { useNavigate } from 'react-router';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { PairGame } from '../game/PairGame.tsx';
import { Page } from '../ui/Page.tsx';
import { Loaded } from './Loaded.tsx';
import { WithCourse } from './useCourse.tsx';

function Game({ course, detail }: { course: CourseId; detail: CourseDetail }) {
  const { source } = useSession();
  const navigate = useNavigate();
  const { resource, retry } = useResource(`game:${source.owner}:${course}`, async () => {
    const [words, done] = await Promise.all([
      source.words(course),
      source.completedLessonIds(course),
    ]);
    const next = detail.units.flatMap((u) => u.lessons).find((l) => !done.includes(l.id));
    return { words, next };
  });
  return (
    <Page narrow>
      <h1 className="sr-only">{copy().ligarPares}</h1>
      <Loaded resource={resource} retry={retry}>
        {({ words, next }) => (
          <PairGame
            words={words}
            course={detail.course}
            {...(next && {
              suggestedLesson: next.title,
              onOpenLesson: () => void navigate(`/curso/${course}/licao/${next.id}`),
            })}
          />
        )}
      </Loaded>
    </Page>
  );
}

export default function GamePage() {
  return (
    <WithCourse>
      {(course, detail) => (
        <Game key={`${course}:${detail.course.id}`} course={course} detail={detail} />
      )}
    </WithCourse>
  );
}
