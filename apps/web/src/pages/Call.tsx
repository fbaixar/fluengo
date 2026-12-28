import { CallScreen } from '../call/CallScreen.tsx';
import { Page } from '../ui/Page.tsx';
import { WithCourse } from './useCourse.tsx';

export default function Call() {
  return (
    <WithCourse>
      {(course, detail) => (
        <Page narrow nav={false}>
          <CallScreen key={course} course={detail.course} />
        </Page>
      )}
    </WithCourse>
  );
}
