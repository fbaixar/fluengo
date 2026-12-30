import { Invite } from '../account/Invite.tsx';
import { CallScreen } from '../call/CallScreen.tsx';
import { useSession } from '../data/session.tsx';
import { Page } from '../ui/Page.tsx';
import { WithCourse } from './useCourse.tsx';

export default function Call() {
  const { source } = useSession();
  return (
    <WithCourse>
      {(course, detail) =>
        source.signedIn ? (
          <Page narrow nav={false}>
            <CallScreen key={course} course={detail.course} />
          </Page>
        ) : (
          <Invite to="call" back="/praticar" />
        )
      }
    </WithCourse>
  );
}
