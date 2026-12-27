import type { CourseDetail } from '@fluengo/contracts';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './forest.css';
import { reducedMotion } from './motion.ts';
import { levelName, UnitScene } from './UnitScene.tsx';

export interface ForestMapProps {
  detail: CourseDetail;
  completedLessonIds: Iterable<string>;
  /** A lição interrompida, se houver. Sem ela, vale a primeira que falta. */
  currentLessonId?: string | undefined;
  onOpenLesson: (lessonId: string, unitId: string) => void;
  /** O filhote de quem estuda, já desenhado. A trilha só o posiciona e anima. */
  companion?: ReactNode;
}

/** Camadas de fundo e de frente andam em ritmos diferentes da rolagem. */
const depth = [
  ['.ff-far', 0.12],
  ['.ff-fore', -0.06],
] as const;

const grovesOf = (woods: HTMLElement) => [...woods.querySelectorAll<HTMLElement>('.ff-grove')];

function Trail({
  detail,
  completedLessonIds,
  currentLessonId,
  onOpenLesson,
  companion,
}: ForestMapProps) {
  const { units } = detail;
  const done = new Set(completedLessonIds);
  const lessons = units.flatMap((unit) => unit.lessons.map((lesson) => ({ unit, lesson })));
  const current =
    lessons.find(({ lesson }) => lesson.id === currentLessonId) ??
    lessons.find(({ lesson }) => !done.has(lesson.id));
  const home = (current?.unit ?? units.at(-1))?.id ?? '';
  const [selected, setSelected] = useState(home);
  const woodsRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  /** Traz o trecho escolhido para a tela, na lição atual ou no começo do caminho. */
  const jump = (unitId: string) => {
    const woods = woodsRef.current;
    const row = woods && grovesOf(woods)[units.findIndex((unit) => unit.id === unitId)];
    if (!woods || !row) return;
    const target = row.querySelector('[aria-current]');
    const bottom = row.offsetHeight - woods.clientHeight;
    const wanted = target
      ? target.getBoundingClientRect().top -
        row.getBoundingClientRect().top -
        woods.clientHeight / 2
      : bottom;
    woods.scrollTop = row.offsetTop + Math.min(bottom, Math.max(0, wanted));
  };

  useLayoutEffect(() => {
    setSelected(home);
    jump(home);
    // Só a troca de lição atual reposiciona; rolar ou escolher no seletor não passa por aqui.
  }, [current?.lesson.id]);

  useEffect(() => {
    const woods = woodsRef.current;
    if (!woods) return;
    const groves = grovesOf(woods);
    const near = (grove: Element, visible: boolean) => grove.toggleAttribute('data-near', visible);
    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(
        (entries) => entries.forEach((entry) => near(entry.target, entry.isIntersecting)),
        // A raiz é a janela: assim a trilha rolada para fora da página também pausa.
        { threshold: 0 },
      );
      groves.forEach((grove) => observer!.observe(grove));
    } else groves.forEach((grove) => near(grove, true));
    const visibility = () => woods.toggleAttribute('data-hidden', document.hidden);
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [units.length]);

  const follow = () => {
    frame.current = 0;
    const woods = woodsRef.current;
    if (!woods) return;
    const groves = grovesOf(woods);
    const middle = woods.scrollTop + Math.min(woods.clientHeight / 2, 450);
    const index = groves.findIndex(
      (grove) => grove.offsetTop <= middle && middle < grove.offsetTop + grove.offsetHeight,
    );
    const unit = units[index];
    if (unit) setSelected(unit.id);
    if (reducedMotion() || document.hidden) return;
    for (const grove of groves) {
      if (!grove.hasAttribute('data-near')) continue;
      const moved = woods.scrollTop - grove.offsetTop;
      for (const [layer, rate] of depth) {
        grove.querySelectorAll<SVGElement>(layer).forEach((element) => {
          element.style.transform = `translate3d(0, ${Math.round(moved * rate)}px, 0)`;
        });
      }
    }
  };

  const onScroll = () => {
    if (frame.current) return;
    const id = requestAnimationFrame(follow);
    // Um quadro que já rodou (nos testes) zera a referência antes desta atribuição.
    frame.current = frame.current || id;
  };

  return (
    <div className="ff-map">
      <div className="ff-compass">
        <h1 tabIndex={-1}>Trilha</h1>
        <select
          aria-label="Ir à unidade"
          value={selected}
          onChange={(event) => {
            setSelected(event.target.value);
            jump(event.target.value);
          }}
        >
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {levelName[unit.level]} · Unidade {unit.order} · {unit.title}
            </option>
          ))}
        </select>
      </div>
      {!current && (
        <p className="ff-note" role="status">
          Trilha completa! Toque em uma lição para praticar de novo.
        </p>
      )}
      <div
        ref={woodsRef}
        className="ff-woods"
        tabIndex={0}
        role="region"
        aria-label="Floresta das lições: suba para explorar"
        onScroll={onScroll}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || event.key !== 'Tab' || event.shiftKey) return;
          const grove = grovesOf(event.currentTarget)[units.findIndex((u) => u.id === selected)];
          const stone = grove?.querySelector<HTMLElement>('[aria-current]');
          const target = stone ?? grove?.querySelector<HTMLElement>('.ff-stone');
          if (!target) return;
          event.preventDefault();
          target.focus();
        }}
      >
        {units.map((unit, index) => (
          <UnitScene
            key={unit.id}
            unit={unit}
            order={0 - index}
            completedLessonIds={done}
            currentLessonId={current?.lesson.id}
            onOpenLesson={onOpenLesson}
            // Curso concluído: o filhote descansa na última lição, sem marcá-la como atual.
            petLessonId={current?.lesson.id ?? lessons.at(-1)?.lesson.id}
            companion={companion}
          />
        ))}
      </div>
    </div>
  );
}

export function ForestMap(props: ForestMapProps) {
  if (!props.detail.units.length) {
    return (
      <div className="ff-map">
        <h1 tabIndex={-1}>Trilha</h1>
        <p className="ff-note" role="status">
          Ainda não há lições neste curso. Volte daqui a pouco.
        </p>
      </div>
    );
  }
  return <Trail key={props.detail.course.id} {...props} />;
}
