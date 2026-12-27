import type { CourseId } from '@fluengo/contracts';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { ReviewSession } from '../review/ReviewSession.tsx';
import { Page } from '../ui/Page.tsx';
import { Loaded } from './Loaded.tsx';
import { WithCourse } from './useCourse.tsx';

function Review({ course }: { course: CourseId }) {
  const { source } = useSession();
  const navigate = useNavigate();
  const [pending] = useState(() => source.pendingReviews());
  const { resource, retry } = useResource(`review:${source.owner}:${course}`, () =>
    source.reviewQueue(course),
  );
  return (
    <Page narrow>
      <h1 className="sr-only">Revisão do dia</h1>
      <Loaded resource={resource} retry={retry}>
        {(items) => (
          <ReviewSession
            items={items}
            course={course}
            pending={pending}
            onSubmit={source.submitReview}
            onHold={source.holdReview}
            onSettled={source.settleReview}
            // Sem conta a resposta é corrigida e guardada no aparelho, com ou sem rede.
            {...(!source.signedIn && { online: true })}
            onExit={() => void navigate('/praticar')}
          />
        )}
      </Loaded>
    </Page>
  );
}

export default function ReviewPage() {
  return <WithCourse>{(course) => <Review course={course} />}</WithCourse>;
}
