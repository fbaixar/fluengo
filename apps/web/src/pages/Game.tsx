import type { CourseId } from '@fluengo/contracts';
import { useNavigate } from 'react-router';
import { api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { PairGame } from '../game/PairGame.tsx';
import { Page } from '../ui/Page.tsx';
import { Loaded } from './Loaded.tsx';
import { WithCourse } from './useCourse.tsx';

function Game({ course }: { course: CourseId }) {
  const { source } = useSession();
  const navigate = useNavigate();
  const { resource, retry } = useResource(`game:${source.owner}:${course}`, async () => {
    const [words, detail, done] = await Promise.all([
      source.words(course),
      // A sugestão de lição é um extra: sem ela, o jogo abre assim mesmo.
      api.course(course).catch(() => undefined),
      source.completedLessonIds(course),
    ]);
    const next = detail?.units.flatMap((u) => u.lessons).find((l) => !done.includes(l.id));
    return { words, next };
  });
  return (
    <Page narrow>
      <h1 className="sr-only">Ligar pares</h1>
      <Loaded resource={resource} retry={retry}>
        {({ words, next }) => (
          <PairGame
            words={words}
            course={course}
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
  return <WithCourse>{(course) => <Game course={course} />}</WithCourse>;
}
