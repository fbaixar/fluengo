import { copy } from '../language/messages/pages.ts';
import { courseIdSchema } from '@fluengo/contracts';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api, ApiFailure } from '../api/client.ts';
import { useSession } from '../data/session.tsx';
import { PlacementTest } from '../placement/PlacementTest.tsx';
import { Page } from '../ui/Page.tsx';
import { Shell } from '../ui/Shell.tsx';
import { Failure, Loading } from '../ui/States.tsx';
import { useCourseAccess, WrongAudienceNotice } from './useCourse.tsx';

export default function Placement() {
  const course = courseIdSchema.safeParse(useParams().courseId).data;
  const { source } = useSession();
  // Entrar na conta aqui também enviaria o progresso do visitante. A troca vale só para o teste.
  const [session, setSession] = useState<{ owner: string; message: string; restart: number }>();
  const owner = session?.owner ?? source.owner;
  async function checked<T>(request: Promise<T>) {
    try {
      return await request;
    } catch (error) {
      if (
        error instanceof ApiFailure &&
        (error.code === 'ACCOUNT_CHANGED' || error.code === 'UNAUTHENTICATED')
      ) {
        const { user } = await api.session();
        setSession({
          restart: (session?.restart ?? 0) + 1,
          owner: user?.id ?? 'guest',
          message: user
            ? copy().aSessaoMudouRecomeceOTeste(user.email)
            : copy().suaSessaoTerminouRecomeceOTeste,
        });
      }
      throw error;
    }
  }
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
        key={session?.restart ?? owner}
        notice={session?.message}
        detail={access.detail}
        onStart={() => checked(api.startPlacement({ course: course! }, owner))}
        onAnswer={(body) => checked(api.answerPlacement(body, owner))}
        onSkip={() => void navigate(`/curso/${course}`)}
        onChoose={(lessonId) => void navigate(`/curso/${course}/licao/${lessonId}`)}
      />
    </Shell>
  );
}
