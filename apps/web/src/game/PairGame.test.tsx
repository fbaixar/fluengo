// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { makeDetail } from '../progress/testing.ts';
import { PairGame, LINE_ANIMATION_MS } from './PairGame.tsx';
import type { GameWord } from './rounds.ts';

afterEach(cleanup);

const WORDS: GameWord[] = [
  { id: 'hello', target: 'hello', pt: 'olá' },
  { id: 'bye', target: 'bye', pt: 'tchau' },
  { id: 'thanks', target: 'thanks', pt: 'obrigado' },
  { id: 'water', target: 'water', pt: 'água' },
  { id: 'coffee', target: 'coffee', pt: 'café' },
];

describe('PairGame', () => {
  it('mostra 5 pares e liga por toque com linha animada em 260 ms', () => {
    const { container } = render(<PairGame words={WORDS} seed={7} course="en" />);

    expect(screen.getByRole('heading', { name: 'Ligue as palavras' })).toBeTruthy();
    expect(screen.getByText('Rodada 1 de 1')).toBeTruthy();
    expect(screen.getByText('Prática livre')).toBeTruthy();
    const pairsBoard = container.querySelector('.fg-board');
    expect(pairsBoard).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'hello' }));
    fireEvent.click(screen.getByRole('button', { name: 'olá' }));

    expect(screen.getByText(/Par certo!/)).toBeTruthy();
    const hello = screen.getByRole('button', { name: 'Par 1 hello' });
    expect((hello as HTMLButtonElement).disabled).toBe(true);
    const path = container.querySelector('.fg-line');
    expect(path).toBeTruthy();
    expect(LINE_ANIMATION_MS).toBe(260);
    expect((path as SVGPathElement).style.animationDuration).toBe('260ms');

    fireEvent.click(screen.getByRole('button', { name: 'bye' }));
    fireEvent.click(screen.getByRole('button', { name: 'tchau' }));
    for (const [word, number] of [
      ['hello', 1],
      ['olá', 1],
      ['bye', 2],
      ['tchau', 2],
    ] as const) {
      const card = screen.getByRole('button', { name: `Par ${number} ${word}` });
      expect(card.textContent).toContain(`✓\u00a0${number}`);
    }
    fireEvent.click(screen.getByRole('button', { name: 'thanks' }));
    fireEvent.click(screen.getByRole('button', { name: 'obrigado' }));
    fireEvent.click(screen.getByRole('button', { name: 'water' }));
    fireEvent.click(screen.getByRole('button', { name: 'água' }));
    fireEvent.click(screen.getByRole('button', { name: 'coffee' }));
    fireEvent.click(screen.getByRole('button', { name: 'café' }));

    expect(screen.getByRole('heading', { name: /completou o jogo/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Jogar de novo' })).toBeTruthy();
    expect(screen.queryByText(/XP/)).toBeNull();
  });

  it('erro pede nova tentativa sem vidas nem relógio', () => {
    render(<PairGame words={WORDS} seed={7} />);

    fireEvent.click(screen.getByRole('button', { name: 'hello' }));
    fireEvent.click(screen.getByRole('button', { name: 'tchau' }));

    expect(screen.getByText(/Ainda não/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Par \d/ })).toBeNull();
    expect((screen.getByRole('button', { name: 'hello' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(screen.queryByText(/vidas|relógio|tempo esgotado/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'hello' }));
    fireEvent.click(screen.getByRole('button', { name: 'olá' }));
    expect(screen.getByText(/Par certo!/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Par 1 olá' })).toBeTruthy();
  });

  it('funciona por teclado com Enter e Espaço', () => {
    render(<PairGame words={WORDS} seed={7} />);

    const hello = screen.getByRole('button', { name: 'hello' });
    hello.focus();
    expect(document.activeElement).toBe(hello);
    fireEvent.keyDown(hello, { key: 'Enter' });
    expect(hello.getAttribute('aria-pressed')).toBe('true');

    const ola = screen.getByRole('button', { name: 'olá' });
    ola.focus();
    fireEvent.keyDown(ola, { key: ' ' });
    expect((hello as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Par certo!/)).toBeTruthy();
  });

  it('usa zero no plural em português e mantém o cartão do jogo', () => {
    const { container } = render(
      <PairGame words={[]} seed={7} suggestedLesson="Oi e tchau" onOpenLesson={() => {}} />,
    );

    expect(screen.getByText(/Você tem 0 traduções diferentes e precisa de 5/)).toBeTruthy();
    const card = container.querySelector('.fg-empty');
    expect(card).toBeTruthy();
    expect(card?.textContent).toContain('Você tem 0 traduções diferentes e precisa de 5');
    expect(card?.querySelector('button')?.textContent).toBe('Ir para a lição');
  });

  it('explica quando há poucas palavras e sugere uma lição', () => {
    const onOpenLesson = vi.fn();
    render(
      <PairGame
        words={WORDS.slice(0, 3)}
        seed={7}
        suggestedLesson="Oi e tchau"
        onOpenLesson={onOpenLesson}
      />,
    );

    expect(screen.getByRole('heading', { name: /faltam palavras/i })).toBeTruthy();
    expect(screen.getByText(/Você tem 3 traduções diferentes e precisa de 5/)).toBeTruthy();
    expect(screen.getByText(/Sugestão de lição: Oi e tchau/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /lição/i }));
    expect(onOpenLesson).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'hello' })).toBeNull();
  });

  it('usa o idioma do curso nos quatro cursos, sem supor dois cursos', () => {
    const cases = [
      ['en', 'en', 'pt-BR', /inglês/i, /português/i],
      ['es-CO', 'es-CO', 'pt-BR', /espanhol/i, /português/i],
      ['en-es', 'en', 'es-CO', /inglês/i, /espanhol/i],
      ['pt-BR', 'pt-BR', 'es-CO', /português/i, /espanhol/i],
    ] as const;
    for (const [id, targetLang, translationLang, targetName, translationName] of cases) {
      const course = makeDetail(id).course;
      const { unmount } = render(
        <PairGame
          words={[
            { id: 'a', target: 'Oi', pt: 'Hola' },
            { id: 'b', target: 'Tchau', pt: 'Adiós' },
            { id: 'c', target: 'Água', pt: 'Agua' },
            { id: 'd', target: 'Café', pt: 'Café' },
            { id: 'e', target: 'Pão', pt: 'Pan' },
          ]}
          seed={7}
          course={course}
        />,
      );
      const targets = screen.getByRole('group', { name: targetName });
      const translations = screen.getByRole('group', { name: translationName });
      expect(targets.querySelector('button')?.getAttribute('lang')).toBe(targetLang);
      expect(translations.querySelector('button')?.getAttribute('lang')).toBe(translationLang);
      unmount();
    }
  });

  it('não coloca traduções repetidas na mesma rodada', () => {
    const words: GameWord[] = [
      { id: 'hello', target: 'hello', pt: 'olá' },
      { id: 'hi', target: 'hi', pt: 'olá' },
      { id: 'bye', target: 'bye', pt: 'tchau' },
      { id: 'thanks', target: 'thanks', pt: 'obrigado' },
      { id: 'water', target: 'water', pt: 'água' },
      { id: 'coffee', target: 'coffee', pt: 'café' },
      { id: 'bread', target: 'bread', pt: 'pão' },
      { id: 'house', target: 'house', pt: 'casa' },
      { id: 'book', target: 'book', pt: 'livro' },
      { id: 'cat', target: 'cat', pt: 'gato' },
    ];
    render(<PairGame words={words} seed={5} />);

    const translations = screen.getByRole('group', { name: /português/i });
    const shown = within(translations)
      .getAllByRole('button')
      .map((button) => button.textContent?.trim());
    expect(shown).toHaveLength(5);
    expect(new Set(shown).size).toBe(5);
    const targets = screen.getByRole('group', { name: /inglês/i });
    expect(within(targets).getAllByRole('button')).toHaveLength(5);
  });
});
