import { PracticeMap } from '../practice/PracticeMap.tsx';
import { Page } from '../ui/Page.tsx';
import { Title } from '../ui/Title.tsx';
import { CourseSwitch, WithCourse } from './useCourse.tsx';

export default function Practice() {
  return (
    <WithCourse>
      {(course) => (
        <Page narrow action={<CourseSwitch course={course} />}>
          <Title>Praticar</Title>
          <PracticeMap course={course} />
        </Page>
      )}
    </WithCourse>
  );
}
