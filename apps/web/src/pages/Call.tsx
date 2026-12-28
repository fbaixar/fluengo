import { CallScreen } from '../call/CallScreen.tsx';
import { Page } from '../ui/Page.tsx';
import { WithCourse } from './useCourse.tsx';

export default function Call() {
  return (
    <WithCourse>
      {(course) => (
        <Page narrow nav={false}>
          <CallScreen key={course} course={course} />
        </Page>
      )}
    </WithCourse>
  );
}
