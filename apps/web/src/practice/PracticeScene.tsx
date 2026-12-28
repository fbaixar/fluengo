import type { CourseId } from '@fluengo/contracts';
import { useRef, useState, type ComponentType, type FocusEvent } from 'react';
import { Link } from 'react-router';
import { PauseButton } from '../living/PauseButton.tsx';
import { useHiddenTab, useInView } from '../living/useAmbient.ts';
import { Flui, type Pose } from '../ui/Flui.tsx';
import { Icon } from '../ui/Icon.tsx';
import { reducedMotion } from '../ui/motion.ts';
import './practice.css';

type Kind = 'review' | 'pairs' | 'level';
type Reaction = 'focus' | 'touch';

interface Spot {
  id: Kind;
  to: string;
  title: string;
  text: string;
  pose: Pose;
  focus: string;
  touch: string;
  icon: 'praticar' | 'voz' | 'trilha';
}

const DEFAULT_MESSAGE = 'Oi! Escolha um lugar da floresta para praticar.';

function spotsFor(course: CourseId): Spot[] {
  return [
    {
      id: 'review',
      to: '/praticar/revisao',
      title: 'Revisão do dia',
      text: 'Relembre as palavras na hora certa.',
      pose: 'pensando',
      focus: 'Vamos revisar o que você já aprendeu?',
      touch: 'Boa! Revisar é lembrar na hora certa.',
      icon: 'praticar',
    },
    {
      id: 'pairs',
      to: '/praticar/jogo',
      title: 'Ligar pares',
      text: 'Um jogo com o que você já estudou.',
      pose: 'comemorando',
      focus: 'Que tal ligar as palavras que combinam?',
      touch: 'Vamos jogar!',
      icon: 'voz',
    },
    {
      id: 'level',
      to: `/nivel/${course}`,
      title: 'Teste de nível',
      text: 'Opcional, para escolher por onde começar.',
      pose: 'lendo',
      focus: 'Quer descobrir por onde começar?',
      touch: 'Pronto para descobrir seu nível?',
      icon: 'trilha',
    },
  ];
}

function ReviewArt() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="34" r="24" fill="var(--lp-art-bg)" />
      <g className="lp-review-glow">
        <circle cx="32" cy="34" r="19" fill="#ffd400" opacity=".35" />
      </g>
      <g className="lp-review-lantern">
        <path
          d="M22 19h20M27 11h10"
          stroke="#001443"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <rect x="20" y="19" width="24" height="31" rx="7" fill="#001443" />
        <rect x="24" y="23" width="16" height="23" rx="4" fill="#ffd400" />
        <path d="M32 27q6 8 0 15q-6-7 0-15" fill="#fff4a8" />
        <path d="M25 55h14" stroke="#001443" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g className="lp-review-spark">
        <path d="M49 14l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" fill="#fff" />
        <circle cx="13" cy="40" r="2.2" fill="#0cf3cf" />
      </g>
    </svg>
  );
}

function PairsArt() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="34" r="24" fill="var(--lp-art-bg)" />
      <path
        className="lp-pair-link"
        d="M23 32Q32 21 41 32"
        fill="none"
        stroke="#001443"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g className="lp-pair lp-pair--a">
        <rect
          x="7"
          y="23"
          width="19"
          height="22"
          rx="7"
          fill="#064ef5"
          stroke="#001443"
          strokeWidth="2.5"
        />
        <path
          d="M12 34l4 4 6-8"
          fill="none"
          stroke="#fff"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g className="lp-pair lp-pair--b">
        <rect
          x="38"
          y="23"
          width="19"
          height="22"
          rx="7"
          fill="#0cf3cf"
          stroke="#001443"
          strokeWidth="2.5"
        />
        <path
          d="M43 34l4 4 6-8"
          fill="none"
          stroke="#001443"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <circle cx="49" cy="47" r="3" fill="#ffd400" stroke="#001443" strokeWidth="2" />
    </svg>
  );
}

function LevelArt() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="34" r="24" fill="var(--lp-art-bg)" />
      <path d="M9 50L26 23L43 50Z" fill="var(--lp-hill-near)" />
      <path d="M26 23l7 11-5 2-4-5-3 5-4-2Z" fill="#fff" opacity=".7" />
      <path d="M32 12v27" stroke="#001443" strokeWidth="3" strokeLinecap="round" />
      <g className="lp-level-flag">
        <path
          d="M33 13l17 6-17 6Z"
          fill="#ffd400"
          stroke="#001443"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </g>
      <g className="lp-level-star">
        <path d="M18 14l1.6 3.4 3.4 1.6-3.4 1.6L18 24l-1.6-3.4L13 19l3.4-1.6Z" fill="#fff" />
      </g>
    </svg>
  );
}

const arts: Record<Kind, ComponentType> = {
  review: ReviewArt,
  pairs: PairsArt,
  level: LevelArt,
};

function Backdrop() {
  return (
    <svg
      className="lp-land"
      viewBox="0 0 640 460"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <g className="lp-sun">
        <circle cx="430" cy="98" r="38" fill="#fff4a8" />
        <circle cx="430" cy="98" r="25" fill="#fffbe0" opacity=".7" />
      </g>
      <g className="lp-clouds" fill="#fff" opacity=".5">
        <path d="M164 96q9-20 31-14q11-16 31-4q20 2 20 18H164Z" />
        <path d="M344 64q7-14 22-9q8-11 22-2q13 1 13 11H344Z" />
      </g>
      <path fill="var(--lp-hill-far)" d="M0 172Q118 94 250 146T520 118T640 150V460H0Z" />
      <path fill="var(--lp-hill-near)" d="M0 254Q160 190 320 246T640 228V460H0Z" />
      <path fill="var(--lp-ground)" d="M0 334Q180 280 340 332T640 310V460H0Z" />
      <path
        className="lp-trail"
        d="M330 118C250 184 420 242 332 312S238 408 320 470"
        fill="none"
        stroke="#ffdb94"
        strokeWidth="28"
        strokeLinecap="round"
        opacity=".85"
      />
      <path
        className="lp-trail"
        d="M330 118C250 184 420 242 332 312S238 408 320 470"
        fill="none"
        stroke="#c38959"
        strokeWidth="3"
        strokeDasharray="6 14"
        strokeLinecap="round"
        opacity=".7"
      />
      <g className="lp-trees">
        <g transform="translate(116 356) scale(.9)">
          <path d="M-8 0Q2-52-6-112H5Q14-40 8 0" fill="var(--lp-trunk)" />
          <path
            d="M0-108Q26-86 36-38L24-40Q50-16 50 10Q2 54-50 10Q-46-16-24-40L-36-38Q-26-86 0-108Z"
            fill="var(--lp-tree-1)"
          />
          <path d="M0-108Q22-88 29-44Q4-24-33-38Q-24-82 0-108Z" fill="var(--lp-tree-2)" />
          <path d="M0-108Q-8-92-10-74L-26-66Q-16-92 0-108Z" fill="var(--lp-tree-3)" />
        </g>
        <g transform="translate(548 342) scale(1.02)">
          <path d="M-8 0Q2-52-6-112H5Q14-40 8 0" fill="var(--lp-trunk)" />
          <path
            d="M0-108Q26-86 36-38L24-40Q50-16 50 10Q2 54-50 10Q-46-16-24-40L-36-38Q-26-86 0-108Z"
            fill="var(--lp-tree-1)"
          />
          <path d="M0-108Q22-88 29-44Q4-24-33-38Q-24-82 0-108Z" fill="var(--lp-tree-2)" />
          <path d="M0-108Q-8-92-10-74L-26-66Q-16-92 0-108Z" fill="var(--lp-tree-3)" />
        </g>
        <g transform="translate(70 430) scale(.56)">
          <path d="M-8 0Q2-52-6-112H5Q14-40 8 0" fill="var(--lp-trunk)" />
          <path
            d="M0-108Q26-86 36-38L24-40Q50-16 50 10Q2 54-50 10Q-46-16-24-40L-36-38Q-26-86 0-108Z"
            fill="var(--lp-tree-1)"
          />
          <path d="M0-108Q22-88 29-44Q4-24-33-38Q-24-82 0-108Z" fill="var(--lp-tree-2)" />
        </g>
        <g transform="translate(588 426) scale(.6)">
          <path d="M-8 0Q2-52-6-112H5Q14-40 8 0" fill="var(--lp-trunk)" />
          <path
            d="M0-108Q26-86 36-38L24-40Q50-16 50 10Q2 54-50 10Q-46-16-24-40L-36-38Q-26-86 0-108Z"
            fill="var(--lp-tree-1)"
          />
          <path d="M0-108Q22-88 29-44Q4-24-33-38Q-24-82 0-108Z" fill="var(--lp-tree-2)" />
        </g>
      </g>
      <g className="lp-fore" fill="var(--lp-leaf)" opacity=".9">
        <path d="M-20 464Q10 390 62 374Q52 418 36 438Q66 414 98 424Q66 464 22 466Z" />
        <path d="M660 460Q628 384 574 370Q588 414 604 434Q574 414 540 426Q574 458 618 462Z" />
        <circle cx="560" cy="96" r="4" fill="#fff4a8" />
        <circle cx="90" cy="132" r="3" fill="#fff4a8" opacity=".8" />
      </g>
    </svg>
  );
}

export interface PracticeSceneProps {
  course: CourseId;
  /** Itens da fila de revisão de hoje, já vindos da fonte do curso. */
  due?: number;
}

export function PracticeScene({ course, due = 0 }: PracticeSceneProps) {
  const [paused, setPaused] = useState(false);
  const [pose, setPose] = useState<Pose>('acenando');
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [active, setActive] = useState<Kind>();
  const fluiRef = useRef<HTMLDivElement>(null);
  const pointer = useRef(false);
  const lastReaction = useRef({ key: '', at: 0 });
  const { ref: sceneRef, near } = useInView<HTMLElement>();
  const hidden = useHiddenTab();
  const spots = spotsFor(course);

  const moveFlui = (reaction: Reaction) => {
    if (paused || reducedMotion() || document.hidden) return;
    const element = fluiRef.current;
    if (!element || typeof element.animate !== 'function') return;
    const frames: Keyframe[] =
      reaction === 'touch'
        ? [
            { transform: 'none' },
            { transform: 'translateY(-9%) rotate(-6deg)' },
            { transform: 'rotate(4deg)' },
            { transform: 'none' },
          ]
        : [
            { transform: 'none' },
            { transform: 'translateY(-4%) rotate(-3deg)' },
            { transform: 'none' },
          ];
    element.animate(frames, { duration: reaction === 'touch' ? 420 : 300, easing: 'ease-out' });
  };

  const react = (spot: Spot, reaction: Reaction) => {
    const now = Date.now();
    const key = `${spot.id}:${reaction}`;
    if (
      reaction === 'touch' &&
      lastReaction.current.key === key &&
      now - lastReaction.current.at < 450
    ) {
      return;
    }
    lastReaction.current = { key, at: now };
    setActive(spot.id);
    setPose(spot.pose);
    setMessage(reaction === 'touch' ? spot.touch : spot.focus);
    moveFlui(reaction);
  };

  const leave = (spot: Spot, event: FocusEvent<HTMLAnchorElement>) => {
    pointer.current = false;
    const parent = event.currentTarget.parentElement;
    if (parent && event.relatedTarget instanceof Node && parent.contains(event.relatedTarget))
      return;
    if (active === spot.id) {
      setActive(undefined);
      setPose('acenando');
      setMessage(DEFAULT_MESSAGE);
    }
  };

  const classes = ['lp-scene', paused ? 'still living-still' : ''].filter(Boolean).join(' ');

  return (
    <section
      ref={sceneRef}
      className={classes}
      data-near={near ? '' : undefined}
      data-hidden={hidden ? '' : undefined}
      aria-label="Clareira de prática na floresta"
    >
      <Backdrop />
      <div className="lp-top">
        <div className="lp-guide">
          <div className="lp-flui" ref={fluiRef} data-pose={pose}>
            <Flui pose={pose} />
          </div>
          <p className="lp-bubble" role="status" aria-live="polite">
            {message}
          </p>
        </div>
        <PauseButton
          paused={paused}
          onToggle={() => setPaused((value) => !value)}
          className="lp-pause living-pause--hide-small"
        />
      </div>

      {due > 0 && (
        <p className="lp-due" role="status">
          <span className="lp-due__dot" aria-hidden="true" />
          {due === 1 ? '1 revisão vencendo' : `${due} revisões vencendo`}
        </p>
      )}

      <ul className="lp-spots" aria-label="Lugares para praticar">
        {spots.map((spot) => {
          const Art = arts[spot.id];
          return (
            <li key={spot.id} className={`lp-spot-item lp-spot-item--${spot.id}`}>
              <Link
                to={spot.to}
                className={`lp-spot lp-spot--${spot.id}`}
                data-kind={spot.id}
                data-active={active === spot.id ? 'true' : undefined}
                onFocus={() => {
                  if (pointer.current) {
                    pointer.current = false;
                    return;
                  }
                  react(spot, 'focus');
                }}
                onBlur={(event) => leave(spot, event)}
                onPointerDown={() => {
                  pointer.current = true;
                  react(spot, 'touch');
                }}
                onClick={() => react(spot, 'touch')}
              >
                <span className={`lp-spot__art lp-art lp-art--${spot.id}`} aria-hidden="true">
                  <Art />
                  {spot.id === 'review' && due > 0 && (
                    <span className="lp-count" aria-hidden="true">
                      {due}
                    </span>
                  )}
                </span>
                <span className="lp-spot__copy">
                  <strong>{spot.title}</strong>
                  <span>{spot.text}</span>
                </span>
                <span className="lp-spot__go" aria-hidden="true">
                  <Icon name="arrow" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
