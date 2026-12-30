import { copy } from '../language/messages/pages.ts';
import type { CourseDetail, CourseId, ReviewItem } from '@fluengo/contracts';
import { localDay } from '@fluengo/learning';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Invite } from '../account/Invite.tsx';
import { useResource } from '../api/useResource.ts';
import { useConnection } from '../connection/ConnectionProvider.tsx';
import { useSession } from '../data/session.tsx';
import { ReviewSession } from '../review/ReviewSession.tsx';
import { timeZone } from '../storage/guest.ts';
import { Page } from '../ui/Page.tsx';
import { Loaded } from './Loaded.tsx';
import { WithCourse } from './useCourse.tsx';

const today = () => localDay(new Date().toISOString(), timeZone());

/** Texto digitado, pista ou resultado na tela: trocar a fila agora apagaria a resposta. */
function answering(screen: HTMLElement) {
  return (
    !!screen.querySelector('.fr-feedback') || !!screen.querySelector('input')?.value.trim().length
  );
}

/**
 * Com a tela aberta de um dia de estudo para o outro, abre uma sessão com a fila do novo dia, mas
 * só quando não há resposta em andamento e depois que a fila chegou.
 */
function useDailyRenewal(load: () => Promise<ReviewItem[]>) {
  const screen = useRef<HTMLDivElement>(null);
  const day = useRef(today());
  const latest = useRef(load);
  latest.current = load;
  const loading = useRef(false);
  const [renewed, setRenewed] = useState<{ day: string; items: ReviewItem[] }>();

  async function check() {
    const next = today();
    const busy = () => !screen.current || answering(screen.current);
    if (next === day.current || loading.current || busy()) return;
    loading.current = true;
    try {
      const items = await latest.current();
      // A pessoa pode ter começado a responder enquanto a fila vinha.
      if (busy()) return;
      day.current = next;
      setRenewed({ day: next, items });
    } catch {
      // Sem rede, a sessão aberta continua; a próxima conferência tenta de novo.
    } finally {
      loading.current = false;
    }
  }
  const run = useRef(check);
  run.current = check;

  useEffect(() => {
    const now = () => void run.current();
    const timer = setInterval(now, 30_000);
    document.addEventListener('visibilitychange', now);
    window.addEventListener('focus', now);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', now);
      window.removeEventListener('focus', now);
    };
  }, []);

  /** Depois de "Continuar", a troca acontece antes de a pessoa começar o item seguinte. */
  const onClick = () => void setTimeout(() => void run.current());
  return { screen, renewed, onClick };
}

function Review({ course, detail }: { course: CourseId; detail: CourseDetail }) {
  const { source } = useSession();
  const { online } = useConnection();
  const navigate = useNavigate();
  const load = () => source.reviewQueue(course);
  const { resource, retry } = useResource(`review:${source.owner}:${course}`, load);
  const { screen, renewed, onClick } = useDailyRenewal(load);
  return (
    <Page narrow>
      <h1 className="sr-only">{copy().revisaoDoDia}</h1>
      <Loaded resource={resource} retry={retry}>
        {(first) => (
          <div ref={screen} onClick={onClick}>
            <ReviewSession
              key={renewed?.day ?? ''}
              items={renewed?.items ?? first}
              course={detail.course}
              onSubmit={source.submitReview}
              onHold={source.holdReview}
              // Quem tira da fila é o próprio envio.
              onSettled={() => {}}
              online={online}
              onExit={() => void navigate('/praticar')}
            />
          </div>
        )}
      </Loaded>
    </Page>
  );
}

export default function ReviewPage() {
  const { source } = useSession();
  return (
    <WithCourse>
      {(course, detail) =>
        source.signedIn ? (
          <Review key={`${source.owner}:${course}`} course={course} detail={detail} />
        ) : (
          <Invite to="review" back="/praticar" />
        )
      }
    </WithCourse>
  );
}
