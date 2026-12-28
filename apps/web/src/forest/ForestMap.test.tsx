// @vitest-environment jsdom
import type { CourseDetail } from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ForestMap } from './ForestMap.tsx';
import { sceneFor } from './scenes.ts';
import { courseDetail } from './testing.ts';

class Observer {
  static all: Observer[] = [];
  targets: Element[] = [];
  disconnect = vi.fn();
  report: IntersectionObserverCallback;
  options: IntersectionObserverInit | undefined;
  constructor(report: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.report = report;
    this.options = options;
    Observer.all.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  show(target: Element, isIntersecting: boolean) {
    this.report(
      [{ target, isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

let reduced = false;
const animate = vi.fn(() => ({ cancel: vi.fn(), finish: vi.fn() }));

beforeEach(() => {
  reduced = false;
  Observer.all = [];
  animate.mockClear();
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    run(0);
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  Element.prototype.animate = animate as unknown as Element['animate'];
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const lessonIds = (detail: CourseDetail) =>
  detail.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.id));
const stones = () => [...document.querySelectorAll<HTMLButtonElement>('.ff-stone')];
const region = () => screen.getByRole('region', { name: /floresta/i });
const select = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Ir à unidade' });
const groves = () => [...document.querySelectorAll<HTMLElement>('.ff-grove')];

function open(
  detail = courseDetail(3),
  done: Parameters<typeof ForestMap>[0]['completedLessonIds'] = [],
  props: Partial<Parameters<typeof ForestMap>[0]> = {},
) {
  const onOpenLesson = vi.fn();
  const view = render(
    <ForestMap detail={detail} completedLessonIds={done} onOpenLesson={onOpenLesson} {...props} />,
  );
  return { ...view, detail, onOpenLesson };
}

it('mostra lição feita, atual e disponível com nome e sinal próprios, sem trancar nada', () => {
  const detail = courseDetail(2);
  const [first, second, third] = lessonIds(detail);
  const { onOpenLesson } = open(detail, [first!]);
  const [done, current, available] = stones();

  expect(done!.getAttribute('aria-label')).toBe('Lição 1.1 · Concluída');
  expect(done!.textContent).toContain('✓');
  expect(current!.getAttribute('aria-label')).toBe('Lição 1.2 · Atual · Continuar');
  expect(current!.getAttribute('aria-current')).toBe('step');
  expect(current!.textContent).toContain('Continuar');
  expect(available!.getAttribute('aria-label')).toBe('Lição 1.3 · Disponível');
  expect(available!.textContent).not.toContain('✓');
  expect(document.querySelectorAll('[aria-current="step"]')).toHaveLength(1);

  expect(stones().some((stone) => stone.disabled)).toBe(false);
  fireEvent.click(stones().at(-1)!);
  fireEvent.click(third ? available! : done!);
  expect(onOpenLesson).toHaveBeenLastCalledWith(third, detail.units[0]!.id);
  expect(second).toBeDefined();
});

it('respeita a lição atual informada, como a interrompida no meio', () => {
  const detail = courseDetail(2);
  const saved = lessonIds(detail)[5]!;
  open(detail, [], { currentLessonId: saved });
  expect(document.querySelector('[aria-current="step"]')!.getAttribute('aria-label')).toBe(
    'Lição 2.2 · Atual · Continuar',
  );
  expect(select().value).toBe(detail.units[1]!.id);
});

it('mantém o DOM na ordem do curso e inverte só por CSS', () => {
  const detail = courseDetail(3);
  open(detail);
  expect(stones().map((stone) => stone.dataset.lesson)).toEqual(lessonIds(detail));
  expect(groves().map((grove) => grove.style.order)).toEqual(['0', '-1', '-2']);
});

it('leva o Tab da região para a lição atual da unidade escolhida', () => {
  const detail = courseDetail(3);
  open(detail, lessonIds(detail).slice(0, 5));
  region().focus();
  fireEvent.keyDown(region(), { key: 'Tab' });
  expect(document.activeElement).toBe(stones()[5]);

  fireEvent.change(select(), { target: { value: detail.units[2]!.id } });
  region().focus();
  fireEvent.keyDown(region(), { key: 'Tab' });
  expect(document.activeElement).toBe(stones()[8]);
});

it('não prende o Shift+Tab nem o Tab dado dentro das lições', () => {
  open();
  region().focus();
  expect(fireEvent.keyDown(region(), { key: 'Tab', shiftKey: true })).toBe(true);
  expect(fireEvent.keyDown(stones()[2]!, { key: 'Tab' })).toBe(true);
});

it('lista no seletor todas as unidades, em qualquer quantidade, e rola até a escolhida', () => {
  const detail = courseDetail(7);
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    const index = groves().indexOf(this);
    return index < 0 ? 0 : (6 - index) * 600;
  });
  open(detail);
  expect(
    within(select())
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(detail.units.map((unit) => `Pré-A1 · Unidade ${unit.order} · ${unit.title}`));
  fireEvent.change(select(), { target: { value: detail.units[4]!.id } });
  expect(region().scrollTop).toBeGreaterThanOrEqual(1200);
  expect(region().scrollTop).toBeLessThan(1800);
});

it('acompanha a rolagem no seletor e move as camadas de fundo', () => {
  const detail = courseDetail(3);
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    const index = groves().indexOf(this);
    return index < 0 ? 0 : (2 - index) * 600;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  open(detail);
  Observer.all[0]!.show(groves()[1]!, true);
  region().scrollTop = 700;
  fireEvent.scroll(region());
  expect(select().value).toBe(detail.units[1]!.id);
  const far = groves()[1]!.querySelector<HTMLElement>('.ff-far')!;
  expect(far.style.transform).toBe('translate3d(0px, 12px, 0px)');
});

it('não desloca camadas nem anima o filhote com movimento reduzido', () => {
  reduced = true;
  open(courseDetail(2), [], { companion: <svg data-testid="pet" /> });
  Observer.all[0]!.show(groves()[0]!, true);
  region().scrollTop = 200;
  fireEvent.scroll(region());
  expect(groves()[0]!.querySelector<HTMLElement>('.ff-far')!.style.transform).toBe('');
  expect(animate).not.toHaveBeenCalled();
});

it('posiciona o filhote recebido na lição atual e anima só o transform até lá', () => {
  const detail = courseDetail(2);
  open(detail, lessonIds(detail).slice(0, 2), { companion: <svg data-testid="pet" /> });
  const pet = screen.getByTestId('pet');
  expect(pet.closest('li')!.querySelector('[aria-current="step"]')).not.toBeNull();
  expect(pet.closest('button')).toBeNull();
  expect(screen.getAllByTestId('pet')).toHaveLength(1);
  const [frames] = animate.mock.calls[0] as unknown as [Keyframe[]];
  expect(frames.flatMap((frame) => Object.keys(frame)).every((key) => key === 'transform')).toBe(
    true,
  );
});

it('faz a floresta crescer só na unidade concluída', () => {
  const detail = courseDetail(2);
  open(detail, lessonIds(detail).slice(0, 4));
  expect(groves()[0]!.classList.contains('ff-bloom')).toBe(true);
  expect(groves()[1]!.classList.contains('ff-bloom')).toBe(false);
  expect(screen.getByText('Unidade concluída')).toBeTruthy();
});

it('trata o curso concluído sem lição atual e continua deixando praticar', () => {
  const detail = courseDetail(2);
  const { onOpenLesson } = open(detail, lessonIds(detail), {
    companion: <svg data-testid="pet" />,
  });
  expect(document.querySelector('[aria-current="step"]')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('Trilha completa');
  expect(screen.getAllByTestId('pet')).toHaveLength(1);
  region().focus();
  fireEvent.keyDown(region(), { key: 'Tab' });
  expect(document.activeElement).toBe(stones()[4]);
  fireEvent.click(stones()[0]!);
  expect(onOpenLesson).toHaveBeenCalledOnce();
});

it('trata o curso sem unidades', () => {
  open(courseDetail(0));
  expect(screen.getByRole('status').textContent).toContain('Ainda não há lições');
  expect(screen.queryByRole('combobox')).toBeNull();
});

it('dá a cada unidade o cenário do seu ID e um padrão às demais', () => {
  expect(sceneFor('en-pre-a1-u01').place).toBe('Bosque das boas-vindas');
  expect(sceneFor('es-co-pre-a1-u01').place).toBe('Vale do Cocora');
  expect(sceneFor('unidade-nova').place).toBe('Clareira da mata');
  expect(sceneFor('constructor').place).toBe('Clareira da mata');
});

it('mostra o nível A2 na unidade e no seletor', () => {
  const detail = courseDetail(1);
  detail.course.levels = ['pre-a1', 'a1', 'a2'];
  detail.units[0]!.id = 'en-a2-u01';
  detail.units[0]!.level = 'a2';
  open(detail);
  expect(
    within(select()).getByRole('option', { name: 'A2 · Unidade 1 · Unidade inventada 1' }),
  ).toBeTruthy();
  expect(document.querySelector('.ff-sign small')!.textContent).toContain('A2 · Unidade 1 ·');
});

it('pausa o que está fora da tela ou com a aba escondida e limpa tudo ao desmontar', () => {
  const removed = vi.spyOn(document, 'removeEventListener');
  const { unmount } = open();
  const observer = Observer.all[0]!;
  expect(observer.targets).toEqual(groves());

  observer.show(groves()[0]!, true);
  expect(groves()[0]!.dataset.near).toBe('');
  observer.show(groves()[0]!, false);
  expect(groves()[0]!.dataset.near).toBeUndefined();

  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
  expect(region().dataset.hidden).toBe('');
  hidden.mockReturnValue(false);
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
  expect(region().dataset.hidden).toBeUndefined();

  unmount();
  expect(observer.disconnect).toHaveBeenCalled();
  expect(removed).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
});

it('não redesenha os trechos quando só o seletor muda', () => {
  const detail = courseDetail(3);
  const read = vi.fn(() => 'Lição contada');
  Object.defineProperty(detail.units[0]!.lessons[0]!, 'title', { get: read });
  open(detail);
  read.mockClear();
  fireEvent.change(select(), { target: { value: detail.units[2]!.id } });
  expect(select().value).toBe(detail.units[2]!.id);
  expect(read).not.toHaveBeenCalled();
});

it('mantém o progresso e a lição atual ao trocar de unidade com iterável de uso único', () => {
  const detail = courseDetail(2, 1);
  const [first] = lessonIds(detail);
  // O contrato da prop proíbe iterador, mas o parecer o passou em tempo de execução:
  // consumir uma única vez não pode apagar o progresso ao mudar de unidade.
  const oneShot = new Set([first!]).values() as unknown as readonly string[];
  open(detail, oneShot);
  expect(stones().map((stone) => stone.getAttribute('aria-label'))).toEqual([
    'Lição 1.1 · Concluída',
    'Lição 2.1 · Atual · Continuar',
  ]);

  fireEvent.change(select(), { target: { value: detail.units[0]!.id } });
  expect(stones().map((stone) => stone.getAttribute('aria-label'))).toEqual([
    'Lição 1.1 · Concluída',
    'Lição 2.1 · Atual · Continuar',
  ]);
});

it('atualiza a tela quando as conclusões mudam de verdade', () => {
  const detail = courseDetail(2, 1);
  const [first, second] = lessonIds(detail);
  const onOpenLesson = vi.fn();
  const view = (completedLessonIds: readonly string[]) => (
    <ForestMap
      detail={detail}
      completedLessonIds={completedLessonIds}
      onOpenLesson={onOpenLesson}
    />
  );
  const { rerender } = render(view([first!]));
  expect(stones().map((stone) => stone.getAttribute('aria-label'))).toEqual([
    'Lição 1.1 · Concluída',
    'Lição 2.1 · Atual · Continuar',
  ]);

  rerender(view([first!, second!]));
  expect(stones().map((stone) => stone.getAttribute('aria-label'))).toEqual([
    'Lição 1.1 · Concluída',
    'Lição 2.1 · Concluída',
  ]);
  expect(document.querySelector('[aria-current="step"]')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('Trilha completa');
});

it('prepara os trechos vizinhos antes de aparecerem', () => {
  const { unmount } = open();
  const ahead = Observer.all[1]!;
  expect(ahead.options?.root).toBe(region());
  expect(ahead.options?.rootMargin).toBe('100% 0px');
  ahead.show(groves()[1]!, true);
  expect(groves()[1]!.dataset.ready).toBe('');
  ahead.show(groves()[1]!, false);
  expect(groves()[1]!.dataset.ready).toBeUndefined();
  unmount();
  expect(ahead.disconnect).toHaveBeenCalled();
});

it('emenda cada trecho no céu do trecho de baixo', () => {
  const detail = courseDetail(2);
  detail.units[0]!.id = 'en-pre-a1-u01';
  detail.units[1]!.id = 'en-pre-a1-u02';
  open(detail);
  const [first, second] = groves();
  expect(second!.style.getPropertyValue('--ff-below')).toBe(
    first!.style.getPropertyValue('--ff-sky'),
  );
});

it('limita o deslocamento das camadas para não cortar o céu nem as montanhas', () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  open(courseDetail(1));
  Observer.all[0]!.show(groves()[0]!, true);
  region().scrollTop = 590;
  fireEvent.scroll(region());
  expect(groves()[0]!.querySelector<HTMLElement>('.ff-far')!.style.transform).toBe(
    'translate3d(0px, 40px, 0px)',
  );
});

it('põe o beija-flor depois da estrada, à frente dela', () => {
  open();
  const grove = groves()[0]!;
  const road = grove.querySelector('.ff-road')!;
  const bird = grove.querySelector('.ff-bird')!;
  expect(bird).toBeTruthy();
  expect(bird.closest('.ff-land')).toBeNull();
  expect(road.compareDocumentPosition(bird) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('pausa o movimento pelo botão, inclusive o deslocamento e a caminhada', () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  const detail = courseDetail(2);
  const ids = lessonIds(detail);
  const onOpenLesson = vi.fn();
  const view = (currentLessonId: string) => (
    <ForestMap
      detail={detail}
      completedLessonIds={[]}
      currentLessonId={currentLessonId}
      onOpenLesson={onOpenLesson}
      companion={<svg data-testid="pet" />}
    />
  );
  const { rerender } = render(view(ids[0]!));
  expect(animate).toHaveBeenCalledTimes(1);
  const pause = screen.getByRole('button', { name: 'Pausar animações' });
  expect(pause.getAttribute('aria-pressed')).toBe('false');
  expect(document.querySelector('.ff-map')!.classList.contains('still')).toBe(false);

  fireEvent.click(pause);
  expect(pause.getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('.ff-map')!.classList.contains('still')).toBe(true);

  Observer.all[0]!.show(groves()[0]!, true);
  region().scrollTop = 200;
  fireEvent.scroll(region());
  expect(groves()[0]!.querySelector<HTMLElement>('.ff-far')!.style.transform).toBe('');

  animate.mockClear();
  rerender(view(ids[1]!));
  expect(animate).not.toHaveBeenCalled();

  fireEvent.click(pause);
  fireEvent.scroll(region());
  expect(groves()[0]!.querySelector<HTMLElement>('.ff-far')!.style.transform).not.toBe('');
});

it('desenha o mesmo terreno dos dois lados de cada divisa, só onde há vizinho', () => {
  open(courseDetail(3));
  const seams = groves().map((grove) => ({
    top: grove.querySelector('.ff-seam-top')?.innerHTML,
    bottom: grove.querySelector('.ff-seam-bottom')?.innerHTML,
  }));
  expect(seams[0]!.top).toContain('<path');
  expect(seams[0]!.bottom).toBeUndefined();
  expect(seams[2]!.top).toBeUndefined();
  expect(seams[1]!.bottom).toBe(seams[0]!.top);
  expect(seams[2]!.bottom).toBe(seams[1]!.top);
});
