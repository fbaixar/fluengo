import { copy } from '../language/messages/forest.ts';
import type { CourseDetail } from '@fluengo/contracts';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PauseButton } from '../living/PauseButton.tsx';
import './forest.css';
import { reducedMotion } from './motion.ts';
import { sceneFor, skyOf } from './scenes.ts';
import { levelName, UnitScene } from './UnitScene.tsx';

export interface ForestMapProps {
  detail: CourseDetail;
  /** Coleção reutilizável: o componente a relê a cada renderização. */
  completedLessonIds: readonly string[] | ReadonlySet<string>;
  /** A lição interrompida, se houver. Sem ela, vale a primeira que falta. */
  currentLessonId?: string | undefined;
  onOpenLesson: (lessonId: string, unitId: string) => void;
  /** O filhote de quem estuda, já desenhado. A trilha só o posiciona e anima. */
  companion?: ReactNode;
  /** Lições que exigem conta, para o visitante saber antes de tocar. */
  lockedLessonIds?: ReadonlySet<string> | undefined;
}

/** Camadas de fundo e de frente andam em ritmos diferentes da rolagem. */
const depth = [
  ['.ff-far', 0.12],
  ['.ff-fore', -0.06],
] as const;
/** Passando disso, o fundo sairia do trecho e apareceria cortado. */
const reach = 40;

const grovesOf = (woods: HTMLElement) => [...woods.querySelectorAll<HTMLElement>('.ff-grove')];

function Trail({
  detail,
  completedLessonIds,
  currentLessonId,
  onOpenLesson,
  companion,
  lockedLessonIds,
}: ForestMapProps) {
  const { units } = detail;
  // Guarda a leitura: mesmo que chegue um iterável de uso único em tempo de execução,
  // ele é consumido uma vez e o conjunto sobrevive às renderizações seguintes.
  const done = useMemo(() => new Set(completedLessonIds), [completedLessonIds]);
  const lessons = units.flatMap((unit) => unit.lessons.map((lesson) => ({ unit, lesson })));
  const current =
    lessons.find(({ lesson }) => lesson.id === currentLessonId) ??
    lessons.find(({ lesson }) => !done.has(lesson.id));
  const home = (current?.unit ?? units.at(-1))?.id ?? '';
  const [selected, setSelected] = useState(home);
  const [paused, setPaused] = useState(false);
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
    const observers: IntersectionObserver[] = [];
    /** Marca nos trechos o que o observador enxerga. */
    const watch = (mark: string, options: IntersectionObserverInit) => {
      if (typeof IntersectionObserver !== 'function') {
        groves.forEach((grove) => grove.toggleAttribute(mark, true));
        return;
      }
      const observer = new IntersectionObserver(
        (entries) =>
          entries.forEach((entry) => entry.target.toggleAttribute(mark, entry.isIntersecting)),
        options,
      );
      groves.forEach((grove) => observer.observe(grove));
      observers.push(observer);
    };
    // A raiz é a janela: assim a trilha rolada para fora da página também pausa.
    watch('data-near', { threshold: 0 });
    // A raiz é a floresta, com uma tela de folga: o vizinho é pintado antes de aparecer.
    watch('data-ready', { root: woods, rootMargin: '100% 0px' });
    const visibility = () => woods.toggleAttribute('data-hidden', document.hidden);
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observers.forEach((observer) => observer.disconnect());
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
    if (paused || reducedMotion() || document.hidden) return;
    // Primeiro todas as leituras, depois todas as escritas: o navegador calcula o layout uma vez.
    const top = woods.scrollTop;
    const moving = groves
      .filter((grove) => grove.hasAttribute('data-near'))
      .map((grove) => [grove, top - grove.offsetTop] as const);
    for (const [grove, moved] of moving) {
      for (const [layer, rate] of depth) {
        const shift = Math.round(Math.max(-reach, Math.min(reach, moved * rate)));
        const element = grove.querySelector<SVGElement>(layer);
        if (element) element.style.transform = `translate3d(0, ${shift}px, 0)`;
      }
    }
  };

  const onScroll = () => {
    if (frame.current) return;
    let ran = false;
    const id = requestAnimationFrame(() => {
      ran = true;
      follow();
    });
    // Um quadro que já rodou (nos testes) não deixa a referência presa.
    if (!ran) frame.current = id;
  };

  // Mudar o seletor, inclusive ao rolar, não pode redesenhar as cenas.
  const doneKey = [...done].join(' ');
  const scenes = useMemo(
    () =>
      units.map((unit, index) => (
        <UnitScene
          key={unit.id}
          unit={unit}
          order={0 - index}
          skyBelow={index ? skyOf(sceneFor(units[index - 1]!.id)) : undefined}
          continues={index < units.length - 1}
          completedLessonIds={done}
          currentLessonId={current?.lesson.id}
          onOpenLesson={onOpenLesson}
          // Curso concluído: o filhote descansa na última lição, sem marcá-la como atual.
          petLessonId={current?.lesson.id ?? lessons.at(-1)?.lesson.id}
          companion={companion}
          paused={paused}
          lockedLessonIds={lockedLessonIds}
        />
      )),
    [units, doneKey, current?.lesson.id, onOpenLesson, companion, paused, lockedLessonIds],
  );

  return (
    <div className={paused ? 'ff-map still living-still' : 'ff-map'}>
      <div className="ff-compass">
        <h1 tabIndex={-1}>{copy().trilha}</h1>
        <select
          aria-label={copy().irAUnidade}
          value={selected}
          onChange={(event) => {
            setSelected(event.target.value);
            jump(event.target.value);
          }}
        >
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {copy().seletor(levelName[unit.level], unit.order, unit.title)}
            </option>
          ))}
        </select>
        <PauseButton
          paused={paused}
          onToggle={() => setPaused((value) => !value)}
          iconOnly
          className="ff-pause"
        />
      </div>
      {!current && (
        <p className="ff-note" role="status">
          {copy().trilhaCompletaToqueEmUmaLicao}
        </p>
      )}
      <div
        ref={woodsRef}
        className="ff-woods"
        tabIndex={0}
        role="region"
        aria-label={copy().florestaDasLicoesSubaParaExplorar}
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
        {scenes}
      </div>
    </div>
  );
}

export function ForestMap(props: ForestMapProps) {
  if (!props.detail.units.length) {
    return (
      <div className="ff-map">
        <h1 tabIndex={-1}>{copy().trilha}</h1>
        <p className="ff-note" role="status">
          {copy().aindaNaoHaLicoesNesteCurso}
        </p>
      </div>
    );
  }
  return <Trail key={props.detail.course.id} {...props} />;
}
