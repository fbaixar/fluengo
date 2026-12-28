import { courseIdSchema } from '@fluengo/contracts';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api, ApiFailure } from '../api/client.ts';
import { useResource } from '../api/useResource.ts';
import { useSession } from '../data/session.tsx';
import { PlacementTest } from '../placement/PlacementTest.tsx';
import { Page } from '../ui/Page.tsx';
import { Shell } from '../ui/Shell.tsx';
import { Failure, Loading } from '../ui/States.tsx';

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
            ? `A sessão mudou. Recomece o teste na conta ${user.email}.`
            : 'Sua sessão terminou. Recomece o teste como visitante.',
        });
      }
      throw error;
    }
  }
  const navigate = useNavigate();
  const { resource, retry } = useResource(`placement:${course}`, () =>
    course ? api.course(course) : Promise.reject(new ApiFailure('not-found')),
  );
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
      <PlacementTest
        key={session?.restart ?? owner}
        notice={session?.message}
        detail={resource.data}
        onStart={() => checked(api.startPlacement({ course: course! }, owner))}
        onAnswer={(body) => checked(api.answerPlacement(body, owner))}
        onSkip={() => void navigate(`/curso/${course}`)}
        onChoose={(lessonId) => void navigate(`/curso/${course}/licao/${lessonId}`)}
      />
    </Shell>
  );
}
