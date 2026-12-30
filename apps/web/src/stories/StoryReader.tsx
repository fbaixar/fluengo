import { copy } from '../language/messages/stories.ts';
// Uma história do começo ao fim: o áudio e a gravação da conclusão vêm por props.
import type { Story } from '@fluengo/contracts';
import { useRef, useState } from 'react';
import flui from '../assets/flui-lendo.webp';
import { useSession } from '../data/session.tsx';
import {
  audienceHtmlLang,
  courseIdFromPrefix,
  targetHtmlLang,
  type CourseLike,
} from '../language/course.ts';
import { SpeedPicker } from '../audio/SpeedPicker.tsx';
import { markStoryRead } from './reading.ts';
import { SceneView } from './Scene.tsx';
import { useTapGuard } from './tapGuard.ts';
import { Title } from './Title.tsx';
import { XpTag } from '../ui/XpTag.tsx';
import type { StoryCompletedRequest } from './types.ts';
import type { Speak } from './useNarration.ts';
import './stories.css';

export type { Speak };

interface Props {
  story: Story;
  courseInfo?: CourseLike;
  speak: Speak;
  /**
   * Chamado ao concluir. Se devolver uma promessa que falha, a tela oferece enviar de novo o
   * mesmo evento.
   */
  onComplete: (event: StoryCompletedRequest) => void | Promise<unknown>;
  onExit: () => void;
  now?: () => Date;
  newId?: () => string;
}

type Delivery = 'sending' | 'saved' | 'failed';

/** O sucesso só aparece depois que o envio resolve. */
const titles: Record<Delivery, string> = {
  get sending() {
    return copy().enviandoAConclusao;
  },
  get saved() {
    return copy().historiaConcluida;
  },
  get failed() {
    return copy().conclusaoNaoGuardada;
  },
};

function Reader({
  story,
  courseInfo,
  speak,
  onComplete,
  onExit,
  now = () => new Date(),
  newId = () => crypto.randomUUID(),
}: Props) {
  const { source } = useSession();
  const course = courseInfo ?? story.course;
  const courseId = courseIdFromPrefix(story.id) ?? story.course;
  const [scene, setScene] = useState(0);
  const [delivery, setDelivery] = useState<Delivery>();
  const [xp, setXp] = useState<Promise<number | undefined>>();
  /** Criado uma única vez: todo reenvio leva o mesmo `eventId`. */
  const event = useRef<StoryCompletedRequest>(undefined);
  const { guard, arm } = useTapGuard();

  const send = async () => {
    if (typeof onComplete !== 'function') {
      setDelivery('failed');
      arm();
      return;
    }
    setDelivery('sending');
    try {
      const done = (await onComplete(event.current!)) as
        { xp?: Promise<number | undefined> } | undefined;
      setXp(done?.xp);
      markStoryRead(source.owner, courseId, story.id);
      setDelivery('saved');
    } catch {
      setDelivery('failed');
    }
    // A tela nova pode surgir sob o dedo de quem tocou duas vezes.
    arm();
  };

  const next = () => {
    if (scene + 1 < story.scenes.length) return setScene(scene + 1);
    if (event.current) return;
    event.current = {
      eventId: newId(),
      course: story.course,
      storyId: story.id,
      occurredAt: now().toISOString(),
    };
    void send();
  };

  return (
    <main className="st-screen">
      <div className="st-top">
        <button type="button" className="st-link" onClick={onExit}>
          {copy().sairDaHistoria}
        </button>
        <span className="st-meta" lang={targetHtmlLang(course)}>
          {story.title.target}
        </span>
      </div>
      <progress
        className="st-progress"
        aria-label={copy().cenasLidas}
        max={story.scenes.length}
        value={delivery ? story.scenes.length : scene}
      />
      {!delivery && <SpeedPicker />}
      {scene === 0 && !delivery && (
        <div className="st-intro">
          <img src={flui} alt="" />
          <p>{copy().toqueEmUmaFraseParaVer}</p>
        </div>
      )}
      {delivery ? (
        <div className="st-done">
          <img src={flui} alt="" />
          <Title key={delivery}>{titles[delivery]}</Title>
          {delivery === 'saved' && <XpTag xp={xp} />}
          <p lang={audienceHtmlLang(course)}>{story.title.pt}</p>
          {delivery === 'failed' ? (
            <>
              <p className="st-warning" role="alert">
                {copy().naoFoiPossivelGuardarAConclusao}
              </p>
              <button type="button" className="st-button" onClick={guard(() => void send())}>
                {copy().enviarDeNovo}
              </button>
            </>
          ) : (
            <p role="status">
              {delivery === 'sending' ? copy().guardandoAConclusao : copy().conclusaoGuardada}
            </p>
          )}
          <div className="st-actions">
            <button type="button" className="st-button st-primary" onClick={guard(onExit)}>
              {copy().voltarAsHistorias}
            </button>
          </div>
        </div>
      ) : (
        <SceneView
          key={scene}
          story={story}
          courseInfo={course}
          index={scene}
          speak={speak}
          guard={guard}
          onNext={next}
        />
      )}
    </main>
  );
}

export function StoryReader(props: Props) {
  return <Reader key={props.story.id} {...props} />;
}
