// @vitest-environment jsdom
import type { StorySummary } from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryList } from './StoryList.tsx';
import { StoryCover, coverSceneFor } from './StoryCover.tsx';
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
      expect(cover.querySelector('.sc-place')).toBeTruthy();
      expect(cover.querySelector('.sc-extra')).toBeTruthy();
      expect(cover.querySelector('.sc-fore')).toBeTruthy();
    }
  });

  it('dá capa própria às 40 histórias, com lugar, segundo elemento e árvore da trilha', () => {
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
      // Conteúdo que vai entrar dos PRs de en-es e pt-BR, lido só pelos ids.
      'en-es-story-a-cat-with-three-names',
      'en-es-story-across-from-the-pharmacy',
      'en-es-story-good-night-samira',
      'en-es-story-i-can-swim-very-well',
      'en-es-story-just-a-coffee',
      'en-es-story-rice-beans-and-tea',
      'en-es-story-the-elevator',
      'en-es-story-the-perfect-jacket',
      'en-es-story-twelve-candles-please',
      'en-es-story-where-is-my-key',
      'pt-BR-story-a-consulta-e-amanha',
      'pt-BR-story-a-conta-do-polvo',
      'pt-BR-story-a-linha-certa',
      'pt-BR-story-a-praia-e-o-cinema',
      'pt-BR-story-a-receita-na-encomenda',
      'pt-BR-story-o-barulho-do-carro',
      'pt-BR-story-o-cracha-trocado',
      'pt-BR-story-o-exame-na-pasta',
      'pt-BR-story-o-prazo-e-a-prova',
      'pt-BR-story-o-vaso-de-suco',
    ];
    const scenes = ids.map((id) => coverSceneFor(id));
    expect(ids).toHaveLength(40);
    expect(new Set(scenes.map((scene) => scene.key)).size).toBe(ids.length);
    for (const scene of scenes) {
      expect(scene.key).not.toBe('capa-padrao');
      expect(scene.place).toBeTruthy();
      expect(scene.extra).toBeTruthy();
    }
    const { container } = render(<StoryCover storyId="en-story-a-cat-with-three-names" />);
    expect(container.querySelector('.sc-place')).toBeTruthy();
    expect(container.querySelector('.sc-extra')).toBeTruthy();
    expect(container.querySelector('.sc-tree path')?.getAttribute('d')).toContain('Q3-50-6-115');
    cleanup();
  });

  it('lugar fechado tem parede, rodapé, piso e janela; lugar aberto não tem quadro nem abajur', () => {
    for (const id of [
      'en-story-the-elevator',
      'en-story-where-is-my-key',
      'en-story-good-night-samira',
      'en-story-the-perfect-jacket',
      'es-CO-story-la-panaderia',
      'pt-BR-story-a-consulta-e-amanha',
      'pt-BR-story-o-cracha-trocado',
    ]) {
      const scene = coverSceneFor(id);
      expect(['room', 'bedroom', 'clinic', 'shelf', 'counter', 'desk']).toContain(scene.place);
      const { container, unmount } = render(<StoryCover storyId={id} />);
      expect(container.querySelector('.sc-indoor')).toBeTruthy();
      expect(container.querySelector('.sc-wall')).toBeTruthy();
      expect(container.querySelector('.sc-baseboard')).toBeTruthy();
      expect(container.querySelector('.sc-floor')).toBeTruthy();
      expect(container.querySelector('.sc-window')).toBeTruthy();
      expect(container.querySelector('.sc-clouds')).toBeNull();
      expect(container.querySelector('.sc-far')).toBeNull();
      expect(container.querySelector('.sc-fore')).toBeNull();
      unmount();
    }
    for (const id of [
      'en-story-just-a-coffee',
      'es-CO-story-hola-sol',
      'pt-BR-story-a-praia-e-o-cinema',
      'en-es-story-a-cat-with-three-names',
    ]) {
      const scene = coverSceneFor(id);
      expect(['room', 'bedroom', 'clinic', 'shelf', 'counter', 'desk']).not.toContain(scene.place);
      expect(scene.extra).not.toBe('lamp');
      const { container, unmount } = render(<StoryCover storyId={id} />);
      expect(container.querySelector('.sc-indoor')).toBeNull();
      expect(container.querySelector('.sc-window')).toBeNull();
      expect(container.querySelector('.sc-clouds')).toBeTruthy();
      expect(container.querySelector('.sc-fore')).toBeTruthy();
      unmount();
    }
  });

  it('uma história sem capa cadastrada recebe a capa padrão sem quebrar', () => {
    const fallback = coverSceneFor('pt-BR-story-ainda-sem-capa');
    expect(fallback.key).toBe('capa-padrao');
    expect(coverSceneFor('curso-desconhecido-story-x').key).toBe('capa-padrao');
    const { container } = render(<StoryCover storyId="pt-BR-story-ainda-sem-capa" />);
    const cover = container.querySelector('.st-cover')!;
    expect(cover.getAttribute('data-scene')).toBe('capa-padrao');
    expect(cover.querySelector('.sc-place')).toBeTruthy();
    expect(cover.querySelector('.sc-extra')).toBeTruthy();
    expect(cover.querySelector('.sc-motif')).toBeTruthy();
    cleanup();
    const unknown = summary(
      'pt-BR-story-ainda-sem-capa',
      'a1',
      'Ainda sem capa',
      'Ainda sem capa',
      3,
    );
    view([unknown]);
    expect(cards()).toHaveLength(1);
    expect(cards()[0]!.querySelector('.st-cover')!.getAttribute('data-scene')).toBe('capa-padrao');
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
    expect(storyState('guest', 'en', coffee.id)).toBe('new');
    view();
    expect(cards().map((card) => card.dataset.state)).toEqual(['new', 'new']);
    expect(screen.getAllByText('Nova')).toHaveLength(2);
    cleanup();

    markStoryOpened('guest', 'en', coffee.id);
    expect(storyState('guest', 'en', coffee.id)).toBe('reading');
    expect(storyState('guest', 'es-CO', coffee.id)).toBe('new');
    view();
    expect(cards()[0]!.dataset.state).toBe('reading');
    expect(screen.getByText('Em andamento')).toBeTruthy();
    expect(screen.getAllByText('Nova')).toHaveLength(1);
    cleanup();

    markStoryRead('guest', 'en', coffee.id);
    expect(storyState('guest', 'en', coffee.id)).toBe('read');
    view();
    expect(cards()[0]!.dataset.state).toBe('read');
    expect(screen.getByText('Lida')).toBeTruthy();
  });

  it('marca como em andamento ao tocar e mantém a leitura por dono e por curso', () => {
    const onOpen = vi.fn();
    view([coffee], onOpen);
    fireEvent.click(cards()[0]!);
    expect(onOpen).toHaveBeenCalledWith(coffee.id);
    expect(storyState('guest', 'en', coffee.id)).toBe('reading');
    expect(storyState('account-1', 'en', coffee.id)).toBe('new');
    expect(storyState('guest', 'es-CO', coffee.id)).toBe('new');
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

  it('pausa as camadas durante a rolagem e retoma quando ela para', async () => {
    view();
    const root = document.querySelector<HTMLElement>('.st-shelf-screen')!;
    expect(root.dataset.scrolling).toBeUndefined();
    fireEvent.scroll(window);
    expect(root.dataset.scrolling).toBe('');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(root.dataset.scrolling).toBeUndefined();
  });

  it('mantém o aviso de lista vazia', () => {
    view([]);
    expect(screen.getByText(/Ainda não há histórias/)).toBeTruthy();
  });
});
