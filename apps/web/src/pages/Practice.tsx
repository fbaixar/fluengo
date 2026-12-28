import type { CourseDetail, CourseId } from '@fluengo/contracts';
import { callLink, useCallEnabled } from '../call/CallEntry.tsx';
import { PracticeMap } from '../practice/PracticeMap.tsx';
import { Page } from '../ui/Page.tsx';
import { Title } from '../ui/Title.tsx';
import { CourseSwitch, WithCourse } from './useCourse.tsx';

function PracticeContent({ course, detail }: { course: CourseId; detail: CourseDetail }) {
  const callEnabled = useCallEnabled();
  const extraSpot = callEnabled
    ? { to: callLink.to, title: callLink.title, text: `Teste · ${callLink.description}` }
    : undefined;
  return (
    <Page narrow action={<CourseSwitch course={course} title={detail.course.title} />}>
      <Title>Praticar</Title>
      <PracticeMap course={course} extraSpot={extraSpot} />
    </Page>
  );
}

export default function Practice() {
  return (
    <WithCourse>
      {(course, detail) => <PracticeContent course={course} detail={detail} />}
    </WithCourse>
  );
}
