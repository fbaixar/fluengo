import type { CourseId } from '@fluengo/contracts';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { speak } from '../audio/voice.ts';
import { useSession } from '../data/session.tsx';
import { uuid } from '../storage/guest.ts';
import { StoryList } from '../stories/StoryList.tsx';
import { StoryReader } from '../stories/StoryReader.tsx';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { Shell } from '../ui/Shell.tsx';
import { CourseSwitch, WithCourse } from './useCourse.tsx';

function List({ course }: { course: CourseId }) {
  const navigate = useNavigate();
  const { resource, retry } = useResource(`stories:${course}`, () => api.stories(course));
  const action = <CourseSwitch course={course} />;
  if (resource.status !== 'ready') {
    return (
      <Page narrow action={action}>
        {resource.status === 'loading' ? (
          <Loading />
        ) : (
          <Failure kind={resource.kind} retry={retry} />
        )}
      </Page>
    );
  }
  return (
    <Shell action={action}>
      <StoryList
        stories={resource.data.stories}
        onOpen={(id) => void navigate(`/historias/${id}`)}
      />
    </Shell>
  );
}

export function StoriesPage() {
  return <WithCourse>{(course) => <List course={course} />}</WithCourse>;
}

export function StoryPage() {
  const id = useParams().storyId!;
  const { source } = useSession();
  const navigate = useNavigate();
  const { resource, retry } = useResource(`story:${id}`, () => api.story(id));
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
      <StoryReader
        story={resource.data.story}
        speak={speak}
        newId={uuid}
        onComplete={source.completeStory}
        onExit={() => void navigate('/historias')}
      />
    </Shell>
  );
}
