// @vitest-environment jsdom
import type { StorySummary } from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryList } from './StoryList.tsx';
import { coverSceneFor } from './StoryCover.tsx';
import { markStoryOpened, markStoryRead, storyState } from './reading.ts';

class Observer {
  static all: Observer[] = [];
  targets: Element[] = [];
  disconnect = vi.fn();
  report: IntersectionObserverCallback;
  constructor(report: IntersectionObserverCallback) {
    this.report = report;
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

const summary = (
  id: string,
  level: StorySummary['level'],
  target: string,
  pt: string,
  minutes: number,
): StorySummary => ({
  id,
  level,
  fromUnitId: 'en-pre-a1-u01',
  title: { target, pt },
  summary: `${pt} em poucas linhas.`,
  minutes,
  review: 'ai-reviewed',
});

const coffee = summary('en-story-just-a-coffee', 'a1', 'Just a coffee', 'Só um café', 5);
const tinto = summary(
  'es-CO-story-un-tinto-por-favor',
  'pre-a1',
  'Un tinto, por favor',
  'Um tinto, por favor',
  3,
);

beforeEach(() => {
  localStorage.clear();
  Observer.all = [];
  vi.stubGlobal('IntersectionObserver', Observer);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const view = (stories: readonly StorySummary[] = [coffee, tinto], onOpen = vi.fn()) =>
  render(
    <MemoryRouter>
      <StoryList stories={stories} onOpen={onOpen} />
    </MemoryRouter>,
  );
const cards = () =>
  [...document.querySelectorAll<HTMLButtonElement>('.st-card')] as HTMLButtonElement[];

describe('estante viva de histórias', () => {
  it('dá uma capa em SVG a cada história, com cenas distintas e camadas', () => {
    view();
    const covers = [...document.querySelectorAll<SVGSVGElement>('.st-cover')];
    expect(covers).toHaveLength(2);
    expect(covers.every((cover) => cover.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(covers[0]!.dataset.scene).not.toBe(covers[1]!.dataset.scene);
    for (const cover of covers) {
      expect(cover.querySelector('.sc-clouds')).toBeTruthy();
      expect(cover.querySelector('.sc-motif')).toBeTruthy();
      expect(cover.querySelector('.sc-fore')).toBeTruthy();
    }
    const ids = [
      'en-story-a-cat-with-three-names',
      'en-story-across-from-the-pharmacy',
      'en-story-good-night-samira',
      'en-story-i-can-swim-very-well',
      'en-story-just-a-coffee',
      'en-story-rice-beans-and-tea',
      'en-story-the-elevator',
      'en-story-the-perfect-jacket',
      'en-story-twelve-candles-please',
      'en-story-where-is-my-key',
      'es-CO-story-el-archivo',
      'es-CO-story-el-turno',
      'es-CO-story-hola-sol',
      'es-CO-story-la-foto',
      'es-CO-story-la-lista',
      'es-CO-story-la-panaderia',
      'es-CO-story-para-llevar',
      'es-CO-story-primera-fila',
      'es-CO-story-un-tinto-por-favor',
      'es-CO-story-una-cama-libre',
    ];
    const scenes = ids.map((id) => coverSceneFor(id).key);
    expect(new Set(scenes).size).toBe(ids.length);
  });

  it('mantém ordem, nível, minutos e textos, e abre pelo id', () => {
    const onOpen = vi.fn();
    view([coffee, tinto], onOpen);
    const list = screen.getByRole('list');
    const buttons = within(list).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual([
      expect.stringContaining('Só um café'),
      expect.stringContaining('Um tinto, por favor'),
    ]);
    expect(buttons[0]!.textContent).toContain('A1 · 5 min');
    expect(buttons[1]!.textContent).toContain('Pré-A1 · 3 min');
    expect(cards()[0]!.querySelector('strong')!.getAttribute('lang')).toBe('en');
    expect(cards()[1]!.querySelector('strong')!.getAttribute('lang')).toBe('es-CO');
    fireEvent.click(buttons[1]!);
    expect(onOpen).toHaveBeenCalledWith(tinto.id);
  });

  it('diferencia nova, em andamento e lida também por texto', () => {
    expect(storyState('guest', coffee.id)).toBe('new');
    view();
    expect(cards().map((card) => card.dataset.state)).toEqual(['new', 'new']);
    expect(screen.getAllByText('Nova')).toHaveLength(2);
    cleanup();

    markStoryOpened('guest', coffee.id);
    expect(storyState('guest', coffee.id)).toBe('reading');
    view();
    expect(cards()[0]!.dataset.state).toBe('reading');
    expect(screen.getByText('Em andamento')).toBeTruthy();
    expect(screen.getAllByText('Nova')).toHaveLength(1);
    cleanup();

    markStoryRead('guest', coffee.id);
    expect(storyState('guest', coffee.id)).toBe('read');
    view();
    expect(cards()[0]!.dataset.state).toBe('read');
    expect(screen.getByText('Lida')).toBeTruthy();
  });

  it('marca como em andamento ao tocar e mantém a leitura por dono', () => {
    const onOpen = vi.fn();
    view([coffee], onOpen);
    fireEvent.click(cards()[0]!);
    expect(onOpen).toHaveBeenCalledWith(coffee.id);
    expect(storyState('guest', coffee.id)).toBe('reading');
    expect(storyState('account-1', coffee.id)).toBe('new');
  });

  it('pausa capas e camadas pelo botão e só as move perto da tela', () => {
    view();
    const root = document.querySelector<HTMLElement>('.st-shelf-screen')!;
    const items = [...document.querySelectorAll<HTMLElement>('.st-shelf__item')];
    const observer = Observer.all[0]!;
    expect(observer.targets).toEqual(items);
    act(() => observer.show(items[0]!, false));
    expect(items[0]!.hasAttribute('data-near')).toBe(false);
    act(() => observer.show(items[0]!, true));
    expect(items[0]!.hasAttribute('data-near')).toBe(true);

    const pause = screen.getByRole('button', { name: 'Pausar animações' });
    fireEvent.click(pause);
    expect(pause.getAttribute('aria-pressed')).toBe('true');
    expect(root.classList.contains('still')).toBe(true);
    fireEvent.click(pause);
    expect(root.classList.contains('still')).toBe(false);

    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(root.dataset.hidden).toBe('');
    hidden.mockReturnValue(false);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(root.dataset.hidden).toBeUndefined();
  });

  it('mantém o aviso de lista vazia', () => {
    view([]);
    expect(screen.getByText(/Ainda não há histórias/)).toBeTruthy();
  });
});
