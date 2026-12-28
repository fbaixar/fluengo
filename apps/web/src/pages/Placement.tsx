import { courseIdSchema } from '@fluengo/contracts';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api/client.ts';
import { PlacementTest } from '../placement/PlacementTest.tsx';
import { Page } from '../ui/Page.tsx';
import { Shell } from '../ui/Shell.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { useCourseAccess, WrongAudienceNotice } from './useCourse.tsx';

export default function Placement() {
  const course = courseIdSchema.safeParse(useParams().courseId).data;
  const navigate = useNavigate();
  const access = useCourseAccess(course);
  if (access.status !== 'ready') {
    return (
      <Page narrow>
        {!course ? (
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
  return (
    <Shell nav={false}>
      <PlacementTest
        detail={access.detail}
        onStart={() => api.startPlacement({ course: course! })}
        onAnswer={api.answerPlacement}
        onSkip={() => void navigate(`/curso/${course}`)}
        onChoose={(lessonId) => void navigate(`/curso/${course}/licao/${lessonId}`)}
      />
    </Shell>
  );
}
