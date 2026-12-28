import type { CourseId } from '@fluengo/contracts';
import { useRef, useState, type ComponentType, type FocusEvent } from 'react';
import { Link } from 'react-router';
import { Tree } from '../forest/Landscape.tsx';
import { copy } from '../language/messages/practice.ts';
import { PauseButton } from '../living/PauseButton.tsx';
import { useHiddenTab, useInView } from '../living/useAmbient.ts';
import { Flui, type Pose } from '../ui/Flui.tsx';
import { Icon } from '../ui/Icon.tsx';
import { reducedMotion } from '../ui/motion.ts';
import './practice.css';

type Kind = 'review' | 'pairs' | 'level' | 'chat';
type Reaction = 'focus' | 'touch';

interface Spot {
  id: Kind;
  to: string;
  title: string;
  text: string;
  pose: Pose;
  focus: string;
  touch: string;
  icon: 'praticar' | 'voz' | 'trilha' | 'historia';
}

/** Ponto extra opcional (por exemplo, "Conversar com o Flui" vindo de outro PR). */
export interface PracticeExtraSpot {
  to: string;
  title: string;
  text: string;
  pose?: Pose;
  focus?: string;
  touch?: string;
}

function spotsFor(course: CourseId, extraSpot?: PracticeExtraSpot): Spot[] {
  const text = copy();
  const base: Spot[] = [
    {
      id: 'review',
      to: '/praticar/revisao',
      title: text.revisaoTitulo,
      text: text.revisaoTexto,
      pose: 'pensando',
      focus: text.revisaoFoco,
      touch: text.revisaoToque,
      icon: 'praticar',
    },
    {
      id: 'pairs',
      to: '/praticar/jogo',
      title: text.paresTitulo,
      text: text.paresTexto,
      pose: 'comemorando',
      focus: text.paresFoco,
      touch: text.paresToque,
      icon: 'voz',
    },
    {
      id: 'level',
      to: `/nivel/${course}`,
      title: text.nivelTitulo,
      text: text.nivelTexto,
      pose: 'lendo',
      focus: text.nivelFoco,
      touch: text.nivelToque,
      icon: 'trilha',
    },
  ];
  if (!extraSpot) return base;
  return [
    ...base,
    {
      id: 'chat',
      to: extraSpot.to,
      title: extraSpot.title,
      text: extraSpot.text,
      pose: extraSpot.pose ?? 'acenando',
      focus: extraSpot.focus ?? text.conversaFoco,
      touch: extraSpot.touch ?? text.conversaToque,
      icon: 'historia',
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

function ChatArt() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="34" r="24" fill="var(--lp-art-bg)" />
      <g className="lp-chat-bubble lp-chat-bubble--a">
        <rect
          x="10"
          y="18"
          width="24"
          height="17"
          rx="7"
          fill="#fff"
          stroke="#001443"
          strokeWidth="2.5"
        />
        <path
          d="M17 35l-2 6 8-6Z"
          fill="#fff"
          stroke="#001443"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="17" cy="26.5" r="1.8" fill="#001443" />
        <circle cx="23" cy="26.5" r="1.8" fill="#001443" />
        <circle cx="29" cy="26.5" r="1.8" fill="#001443" />
      </g>
      <g className="lp-chat-bubble lp-chat-bubble--b">
        <rect
          x="29"
          y="31"
          width="24"
          height="17"
          rx="7"
          fill="#0cf3cf"
          stroke="#001443"
          strokeWidth="2.5"
        />
        <path
          d="M47 48l2 6-8-6Z"
          fill="#0cf3cf"
          stroke="#001443"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M37 40h10M37 44h6" stroke="#001443" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <path d="M49 14l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" fill="#ffd400" />
    </svg>
  );
}

const arts: Record<Kind, ComponentType> = {
  review: ReviewArt,
  pairs: PairsArt,
  level: LevelArt,
  chat: ChatArt,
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
      <g className="lp-orbit">
        <g className="lp-sun">
          <circle cx="430" cy="98" r="38" fill="#fff4a8" />
          <circle cx="430" cy="98" r="25" fill="#fffbe0" opacity=".7" />
        </g>
        <g className="lp-moon">
          <path d="M442 64a36 36 0 1 0 18 66a29 29 0 0 1-18-66Z" fill="#fff4b8" />
          <circle cx="406" cy="74" r="3" fill="#fff" opacity=".85" />
          <circle cx="470" cy="128" r="2.4" fill="#fff" opacity=".7" />
        </g>
      </g>
      <g className="lp-stars" fill="#fff">
        <circle cx="358" cy="66" r="2" />
        <circle cx="486" cy="58" r="1.6" />
        <circle cx="512" cy="112" r="1.8" />
        <circle cx="370" cy="130" r="1.4" />
      </g>
      <g className="lp-clouds" fill="#fff" opacity=".5">
        <path d="M164 96q9-20 31-14q11-16 31-4q20 2 20 18H164Z" />
        <path d="M344 64q7-14 22-9q8-11 22-2q13 1 13 11H344Z" />
      </g>
      <path fill="var(--lp-hill-far)" d="M0 172Q118 94 250 146T520 118T640 150V460H0Z" />
      <path fill="var(--lp-hill-near)" d="M0 254Q160 190 320 246T640 228V460H0Z" />
      <path fill="var(--lp-ground)" d="M0 334Q180 280 340 332T640 310V460H0Z" />
      <g className="lp-road">
        <path
          d="M334 96C308 128 274 156 282 190C290 218 330 232 340 256C352 280 350 304 320 328C288 354 232 374 244 408C252 436 286 448 296 474L346 474C336 444 298 430 290 404C286 376 344 352 366 324C386 298 362 272 350 250C338 226 302 210 300 188C298 166 330 146 346 96Z"
          fill="#ffdb94"
          stroke="#935a39"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M340 96C319 130 290 158 292 190C294 214 336 232 346 254C358 280 354 302 330 326C300 354 252 376 266 406C276 432 308 446 320 474"
          fill="none"
          stroke="#c38959"
          strokeWidth="2.6"
          strokeDasharray="5 13"
          strokeLinecap="round"
          opacity=".85"
        />
      </g>
      {/* O morro passa na frente do começo da estrada, que some atrás dele. */}
      <path
        className="lp-crest"
        fill="var(--lp-hill-far)"
        d="M100 200C160 90 248 66 322 74C398 82 462 136 524 152C474 162 430 160 388 174C344 188 326 210 286 208C236 206 158 214 100 200Z"
      />
      <g className="lp-trees">
        <Tree x={116} y={366} s={0.95} palm={false} className="lp-tree" />
        <Tree x={542} y={354} s={1.04} palm={false} className="lp-tree" />
        <Tree x={70} y={426} s={0.56} palm={false} className="lp-tree" />
        <Tree x={588} y={422} s={0.6} palm={false} className="lp-tree" />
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
  /** Quarto ponto opcional, como "Conversar com o Flui"; sem ele, a clareira fica com três. */
  extraSpot?: PracticeExtraSpot | undefined;
}

export function PracticeScene({ course, due = 0, extraSpot }: PracticeSceneProps) {
  const [paused, setPaused] = useState(false);
  const [pose, setPose] = useState<Pose>('acenando');
  const [speech, setSpeech] = useState<{ id: Kind; reaction: Reaction } | null>(null);
  const [active, setActive] = useState<Kind>();
  const fluiRef = useRef<HTMLDivElement>(null);
  const pointer = useRef(false);
  const lastReaction = useRef({ key: '', at: 0 });
  const { ref: sceneRef, near } = useInView<HTMLElement>();
  const hidden = useHiddenTab();
  const spots = spotsFor(course, extraSpot);
  const speechSpot = speech ? spots.find((spot) => spot.id === speech.id) : undefined;
  const message =
    speech && speechSpot
      ? speech.reaction === 'touch'
        ? speechSpot.touch
        : speechSpot.focus
      : copy().mensagemInicial;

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
    setSpeech({ id: spot.id, reaction });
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
      setSpeech(null);
    }
  };

  const classes = ['lp-scene', paused ? 'still' : '', paused ? 'living-still' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <section
      ref={sceneRef}
      className={classes}
      data-slots={spots.length}
      data-near={near ? '' : undefined}
      data-hidden={hidden ? '' : undefined}
      aria-label={copy().cenaRotulo}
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
          {copy().vencendo(due)}
        </p>
      )}

      <ul className="lp-spots" data-slots={spots.length} aria-label={copy().lugaresRotulo}>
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
