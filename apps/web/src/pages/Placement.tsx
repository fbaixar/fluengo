import { courseIdSchema } from '@fluengo/contracts';
import { useNavigate, useParams } from 'react-router';
import { api, ApiFailure } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { PlacementTest } from '../placement/PlacementTest.tsx';
import { Page } from '../ui/Page.tsx';
import { Shell } from '../ui/Shell.tsx';
import { Failure, Loading } from '../ui/States.tsx';

export default function Placement() {
  const course = courseIdSchema.safeParse(useParams().courseId).data;
  const { source } = useSession();
  const navigate = useNavigate();
  const { resource, retry } = useResource(`placement:${course}`, () =>
    course ? api.course(course) : Promise.reject(new ApiFailure('not-found')),
  );
  if (resource.status !== 'ready') {
    return (
      <Page narrow>
        {resource.status === 'loading' ? (
          <Loading />
        ) : (
          <Failure kind={resource.kind} retry={retry} />
        )}
      </Page>
    );
  }
  return (
    <Shell nav={false}>
      <PlacementTest
        detail={resource.data}
        onStart={() => api.startPlacement({ course: course! }, source.owner)}
        onAnswer={(body) => api.answerPlacement(body, source.owner)}
        onSkip={() => void navigate(`/curso/${course}`)}
        onChoose={(lessonId) => void navigate(`/curso/${course}/licao/${lessonId}`)}
      />
    </Shell>
  );
}
