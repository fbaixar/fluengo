import { copy } from '../language/messages/forest.ts';
import type { CourseDetail } from '@fluengo/contracts';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Hummingbird, Landscape, Road, Seam } from './Landscape.tsx';
import { reducedMotion } from './motion.ts';
import { sceneFor, skyOf } from './scenes.ts';

export type Unit = CourseDetail['units'][number];

export const levelName: Record<Unit['level'], string> = {
  get 'pre-a1'() {
    return copy().preA;
  },
  a1: 'A1',
  a2: 'A2',
  b1: 'B1',
  b2: 'B2',
  c1: 'C1',
};

const offsets = [42, -47, 58, -66];
const offset = (index: number) => offsets[index % offsets.length]!;
/** Distância vertical entre duas pedras, em px. */
const gap = 117;

/** Posiciona o filhote recebido e o faz caminhar da pedra anterior até a atual. */
function Pet({ index, paused, children }: { index: number; paused: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const animated = useRef<number | null>(null);
  useEffect(() => {
    if (paused || reducedMotion() || document.hidden) return;
    if (animated.current === index) return;
    animated.current = index;
    const dx = index ? offset(index - 1) - offset(index) : 0;
    const walk = ref.current?.animate?.(
      [{ transform: `translate(${dx}px, ${gap}px)` }, { transform: 'translate(0, 0)' }],
      { duration: 740, easing: 'ease-in-out' },
    );
    return () => walk?.cancel();
  }, [index, paused]);
  return (
    <div ref={ref} className="ff-pet" aria-hidden="true">
      {children}
    </div>
  );
}

export interface UnitSceneProps {
  unit: Unit;
  completedLessonIds: ReadonlySet<string>;
  currentLessonId?: string | undefined;
  onOpenLesson: (lessonId: string, unitId: string) => void;
  /** Onde o filhote fica; sem informar, na lição atual. */
  petLessonId?: string | undefined;
  companion?: ReactNode;
  /** Posição visual, de baixo para cima. O DOM continua na ordem do curso. */
  order?: number;
  /** Céu do trecho de baixo, em que o chão deste se dissolve. */
  skyBelow?: string | undefined;
  /** Há um trecho acima: a mata continua pelo topo. */
  continues?: boolean;
  /** Pausa também a caminhada do filhote (Web Animations). */
  paused?: boolean;
  /** Lições que só abrem com conta; o visitante já as vê identificadas. */
  lockedLessonIds?: ReadonlySet<string> | undefined;
}

export function UnitScene({
  unit,
  completedLessonIds,
  currentLessonId,
  onOpenLesson,
  petLessonId = currentLessonId,
  companion,
  order = 0,
  skyBelow,
  continues = false,
  paused = false,
  lockedLessonIds,
}: UnitSceneProps) {
  const scene = sceneFor(unit.id);
  const bloom =
    unit.lessons.length > 0 && unit.lessons.every((lesson) => completedLessonIds.has(lesson.id));
  const headingId = `ff-${unit.id}`;
  const style = {
    order,
    '--ff-sky': skyOf(scene),
    '--ff-below': skyBelow,
    '--ff-rows': unit.lessons.length,
  } as CSSProperties;
  return (
    <section
      className={bloom ? 'ff-grove ff-bloom' : 'ff-grove'}
      style={style}
      aria-labelledby={headingId}
    >
      <Landscape scene={scene} />
      <span className="ff-fade" aria-hidden="true" />
      {continues && <Seam edge="top" />}
      {skyBelow && <Seam edge="bottom" />}
      <Road />
      <Hummingbird />
      <span className="ff-spark" aria-hidden="true" />
      <div className="ff-sign">
        <small>
          <span
            aria-hidden="true"
            className={
              unit.lessons.some((l) => l.id === currentLessonId) ? 'ff-node ff-here' : 'ff-node'
            }
          >
            {bloom ? '\u2713' : unit.order}
          </span>
          {copy().seletor(levelName[unit.level], unit.order, scene.place)}
        </small>
        <h2 id={headingId}>{unit.title}</h2>
        {bloom && <small>{copy().unidadeConcluida}</small>}
      </div>
      <ol className="ff-trail">
        {unit.lessons.map((lesson, index) => {
          const done = completedLessonIds.has(lesson.id);
          const current = lesson.id === currentLessonId;
          const locked = lockedLessonIds?.has(lesson.id) ?? false;
          const state = locked
            ? copy().precisaDeConta
            : current
              ? copy().atualContinuar
              : done
                ? copy().concluida
                : copy().disponivel;
          const x = offset(index);
          return (
            <li
              key={lesson.id}
              className={x > 0 ? 'ff-spot ff-right' : 'ff-spot'}
              style={{ '--ff-x': `${x}px`, bottom: 49 + index * gap } as CSSProperties}
            >
              {lesson.id === petLessonId && companion != null && (
                <Pet index={index} paused={paused}>
                  {companion}
                </Pet>
              )}
              <button
                type="button"
                className={`ff-stone${done ? ' ff-done' : ''}${locked ? ' ff-locked' : ''}`}
                data-lesson={lesson.id}
                data-requires-account={locked ? 'true' : undefined}
                aria-current={current ? 'step' : undefined}
                aria-label={`${lesson.title} · ${state}`}
                onClick={() => onOpenLesson(lesson.id, unit.id)}
              >
                <b aria-hidden="true">{done ? '✓' : index + 1}</b>
                <span>
                  {lesson.title}
                  {current && !locked && <small>{copy().continuar}</small>}
                  {locked && <small>{copy().precisaDeConta}</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
