import { courseTitle } from '../pages/levels.ts';
import type { CourseDetail, CourseId } from '@fluengo/contracts';
import { useNavigate, useParams } from 'react-router';
import { Invite } from '../account/Invite.tsx';
import { api, ApiFailure } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { speak } from '../audio/voice.ts';
import { useSession } from '../data/session.tsx';
import { courseIdFromPrefix } from '../language/course.ts';
import { uuid } from '../storage/guest.ts';
import { StoryList } from '../stories/StoryList.tsx';
import { StoryReader } from '../stories/StoryReader.tsx';
import { Page } from '../ui/Page.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { Shell } from '../ui/Shell.tsx';
import { CourseSwitch, useCourseAccess, WithCourse, WrongAudienceNotice } from './useCourse.tsx';

function List({ course, detail }: { course: CourseId; detail: CourseDetail }) {
  const navigate = useNavigate();
  const { resource, retry } = useResource(`stories:${course}`, () => api.stories(course));
  const action = <CourseSwitch course={course} title={courseTitle(detail.course)} />;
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
        course={detail.course}
        onOpen={(id) => void navigate(`/historias/${id}`)}
      />
    </Shell>
  );
}

export function StoriesPage() {
  return <WithCourse>{(course, detail) => <List course={course} detail={detail} />}</WithCourse>;
}

function StoryContent({
  id,
  detail,
  complete,
}: {
  id: string;
  detail: CourseDetail;
  complete: Parameters<typeof StoryReader>[0]['onComplete'];
}) {
  const navigate = useNavigate();
  const { resource, retry } = useResource(`story:${id}`, async () => {
    const response = await api.story(id);
    if (response.story.course !== detail.course.id) throw new ApiFailure('not-found');
    return response;
  });
  if (resource.status !== 'ready') {
    return (
      <Page narrow nav={false}>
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
        courseInfo={detail.course}
        speak={speak}
        newId={uuid}
        onComplete={complete}
        onExit={() => void navigate('/historias')}
      />
    </Shell>
  );
}

export function StoryPage() {
  const id = useParams().storyId!;
  const { source } = useSession();
  const courseId = courseIdFromPrefix(id);
  const access = useCourseAccess(courseId);
  if (!courseId) {
    return (
      <Page narrow nav={false}>
        <Failure kind="not-found" />
      </Page>
    );
  }
  if (access.status === 'loading') {
    return (
      <Page narrow nav={false}>
        <Loading />
      </Page>
    );
  }
  if (access.status === 'failed') {
    return (
      <Page narrow nav={false}>
        <Failure kind={access.kind} retry={access.retry} />
      </Page>
    );
  }
  if (access.status === 'wrong') {
    return (
      <Page narrow nav={false}>
        <WrongAudienceNotice access={access} />
      </Page>
    );
  }
  if (access.status !== 'ready') return null;
  if (!source.signedIn) return <Invite to="story" back="/historias" />;
  return <StoryContent key={id} id={id} detail={access.detail} complete={source.completeStory} />;
}
