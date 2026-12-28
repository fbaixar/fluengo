// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guestStore } from '../storage/guest.ts';
import { fakeApi } from '../testing/server.ts';
import { PracticeMap } from './PracticeMap.tsx';
import { PracticeScene } from './PracticeScene.tsx';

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

let reduced = false;
const animate = vi.fn((...args: [Keyframe[], KeyframeAnimationOptions?]) => {
  void args;
  return { cancel: vi.fn(), finish: vi.fn() };
});

beforeEach(() => {
  reduced = false;
  Observer.all = [];
  animate.mockClear();
  localStorage.clear();
  guestStore.setCourse('en');
  vi.stubGlobal('IntersectionObserver', Observer);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
  }));
  Element.prototype.animate = animate as unknown as Element['animate'];
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const view = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);
const scene = () => document.querySelector<HTMLElement>('.lp-scene')!;
const bubble = () => screen.getByRole('status').textContent ?? '';

describe('Praticar como lugar da floresta', () => {
  it('mantém as rotas e os textos dos três pontos, cada um com arte própria', () => {
    view(<PracticeScene course="en" due={0} />);
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/praticar/revisao',
      '/praticar/jogo',
      '/nivel/en',
    ]);
    expect(links.map((link) => link.textContent)).toEqual([
      expect.stringContaining('Revisão do dia'),
      expect.stringContaining('Ligar pares'),
      expect.stringContaining('Teste de nível'),
    ]);
    expect(links.map((link) => link.dataset.kind)).toEqual(['review', 'pairs', 'level']);
    expect(scene().querySelectorAll('.lp-spot__art svg')).toHaveLength(3);
    expect(scene().querySelector('.lp-art--review')).toBeTruthy();
    expect(scene().querySelector('.lp-art--pairs')).toBeTruthy();
    expect(scene().querySelector('.lp-art--level')).toBeTruthy();
    expect(scene().dataset.slots).toBe('3');
  });

  it('usa a árvore da trilha, o morro na frente da estrada e lua no escuro', () => {
    view(<PracticeScene course="en" due={0} />);
    const trees = scene().querySelectorAll('.lp-tree');
    expect(trees).toHaveLength(4);
    expect(trees[0]!.querySelector('path')!.getAttribute('d')).toContain('Q3-50-6-115');
    expect(scene().querySelector('.lp-crest')).toBeTruthy();
    expect(scene().querySelector('.lp-road')).toBeTruthy();
    expect(scene().querySelector('.lp-sun')).toBeTruthy();
    expect(scene().querySelector('.lp-moon')).toBeTruthy();
  });

  it('aceita um quarto ponto opcional, como o Flui, sem mudar os três atuais', () => {
    view(
      <PracticeScene
        course="en"
        due={0}
        extraSpot={{
          to: '/praticar/conversa',
          title: 'Conversar com o Flui',
          text: 'Uma conversa curta para praticar.',
        }}
      />,
    );
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(4);
    expect(links.slice(0, 3).map((link) => link.dataset.kind)).toEqual([
      'review',
      'pairs',
      'level',
    ]);
    expect(links[3]!.getAttribute('href')).toBe('/praticar/conversa');
    expect(links[3]!.textContent).toContain('Conversar com o Flui');
    expect(links[3]!.dataset.kind).toBe('chat');
    expect(scene().dataset.slots).toBe('4');
    expect(scene().querySelectorAll('.lp-spot-item')).toHaveLength(4);
    expect(scene().querySelector('.lp-art--chat')).toBeTruthy();
    fireEvent.focus(links[3]!);
    expect(bubble()).toContain('conversar');
  });

  it('mostra a revisão vencendo quando há itens, sem mostrar zero', () => {
    const first = view(<PracticeScene course="en" due={3} />);
    expect(screen.getByText('3 revisões vencendo')).toBeTruthy();
    first.unmount();
    const second = view(<PracticeScene course="en" due={1} />);
    expect(screen.getByText('1 revisão vencendo')).toBeTruthy();
    second.unmount();
    view(<PracticeScene course="en" due={0} />);
    expect(screen.queryByText(/vencendo/)).toBeNull();
  });

  it('faz o Flui mudar de pose e falar ao receber foco e toque', () => {
    const { container } = view(<PracticeScene course="en" due={0} />);
    const [review, pairs] = screen.getAllByRole('link');
    expect(bubble().toLowerCase()).toContain('escolha');
    const pose = () => container.querySelector('.lp-flui img')?.getAttribute('src') ?? '';
    expect(pose()).toContain('acenando');

    fireEvent.focus(review!);
    expect(bubble()).toContain('revisar');
    expect(pose()).toContain('pensando');
    expect(animate).toHaveBeenCalled();
    const frames = animate.mock.calls.flatMap((call) => call[0]);
    expect(frames.flatMap((frame) => Object.keys(frame)).every((key) => key === 'transform')).toBe(
      true,
    );

    animate.mockClear();
    fireEvent.pointerDown(pairs!);
    expect(bubble()).toContain('jogar');
    expect(pose()).toContain('comemorando');
    expect(animate).toHaveBeenCalled();
  });

  it('pausa tudo pelo botão, inclusive os gestos do Flui', () => {
    view(<PracticeScene course="en" due={0} />);
    const pause = screen.getByRole('button', { name: 'Pausar animações' });
    expect(pause.getAttribute('aria-pressed')).toBe('false');
    expect(scene().classList.contains('still')).toBe(false);

    fireEvent.click(pause);
    expect(pause.getAttribute('aria-pressed')).toBe('true');
    expect(scene().classList.contains('still')).toBe(true);

    animate.mockClear();
    fireEvent.focus(screen.getAllByRole('link')[0]!);
    fireEvent.pointerDown(screen.getAllByRole('link')[1]!);
    expect(animate).not.toHaveBeenCalled();

    fireEvent.click(pause);
    expect(pause.getAttribute('aria-pressed')).toBe('false');
    expect(scene().classList.contains('still')).toBe(false);
  });

  it('não anima gestos com movimento reduzido', () => {
    reduced = true;
    view(<PracticeScene course="en" due={0} />);
    fireEvent.focus(screen.getAllByRole('link')[0]!);
    fireEvent.pointerDown(screen.getAllByRole('link')[1]!);
    expect(animate).not.toHaveBeenCalled();
  });

  it('só anima perto da tela e pausa com a aba escondida', () => {
    view(<PracticeScene course="en" due={0} />);
    const observer = Observer.all[0]!;
    expect(observer.targets).toEqual([scene()]);
    act(() => observer.show(scene(), false));
    expect(scene().hasAttribute('data-near')).toBe(false);
    act(() => observer.show(scene(), true));
    expect(scene().hasAttribute('data-near')).toBe(true);

    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(scene().dataset.hidden).toBe('');
    hidden.mockReturnValue(false);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(scene().dataset.hidden).toBeUndefined();
  });
});

describe('Praticar com os dados da revisão', () => {
  it('conta a fila do dia que já existe na fonte do curso', async () => {
    const items = [
      { itemId: 'a', vocabularyId: 'a', target: 'apple', pt: 'maçã', dueOn: '2026-03-01' },
      { itemId: 'b', vocabularyId: 'b', target: 'bread', pt: 'pão', dueOn: '2026-03-01' },
    ];
    vi.stubGlobal(
      'fetch',
      fakeApi(() => ({ items })),
    );
    view(<PracticeMap course="en" />);
    expect(await screen.findByText('2 revisões vencendo')).toBeTruthy();
  });

  it('abre a floresta em dia se a fila vazia ou falhar', async () => {
    vi.stubGlobal(
      'fetch',
      fakeApi(() => ({ items: [] })),
    );
    view(<PracticeMap course="en" />);
    const link = await screen.findByRole('link', { name: /Revisão do dia/ });
    expect(link.getAttribute('href')).toBe('/praticar/revisao');
    expect(screen.queryByText(/vencendo/)).toBeNull();
  });
});
