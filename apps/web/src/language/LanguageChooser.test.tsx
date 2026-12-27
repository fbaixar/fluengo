// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageChooser } from './LanguageChooser.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LanguageChooser', () => {
  it('pergunta em português e espanhol, cada opção no próprio idioma', () => {
    const { container } = render(<LanguageChooser onChoose={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(
      'Qual idioma você fala?',
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('¿Qué idioma hablas?');
    const portuguese = screen.getByRole('button', { name: 'Falo português' });
    const spanish = screen.getByRole('button', { name: 'Hablo español' });
    expect(portuguese.getAttribute('lang')).toBe('pt-BR');
    expect(spanish.getAttribute('lang')).toBe('es-CO');
    expect(portuguese.hasAttribute('aria-pressed')).toBe(false);
    expect(spanish.hasAttribute('aria-pressed')).toBe(false);
    expect(container.querySelector('.lang-forest')).toBeTruthy();
    expect(screen.getAllByAltText('Fluengo').length).toBeGreaterThanOrEqual(1);
  });

  it('só pré-destaca o idioma sugerido, sem escolher nem anunciar como selecionado', () => {
    const onChoose = vi.fn();
    render(<LanguageChooser suggested="es-CO" onChoose={onChoose} />);
    const spanish = screen.getByRole('button', { name: /Hablo español/ });
    const portuguese = screen.getByRole('button', { name: 'Falo português' });
    expect(spanish.getAttribute('data-suggested')).toBe('true');
    expect(portuguese.hasAttribute('data-suggested')).toBe(false);
    expect(spanish.hasAttribute('aria-pressed')).toBe(false);
    expect(spanish.textContent).toContain('Sugerido');
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('ao focar ou tocar uma opção, o Flui cumprimenta no idioma e a floresta reage', () => {
    const { container } = render(<LanguageChooser onChoose={vi.fn()} />);
    const root = container.querySelector('.lang-chooser')!;
    const portuguese = screen.getByRole('button', { name: 'Falo português' });
    const spanish = screen.getByRole('button', { name: 'Hablo español' });

    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.focus(portuguese);
    expect(screen.getByRole('status').textContent).toBe('Oi!');
    expect(screen.getByRole('status').getAttribute('lang')).toBe('pt-BR');
    expect(root.getAttribute('data-active')).toBe('pt-BR');

    fireEvent.pointerDown(spanish);
    expect(screen.getByRole('status').textContent).toBe('¡Hola!');
    expect(screen.getByRole('status').getAttribute('lang')).toBe('es-CO');
    expect(root.getAttribute('data-active')).toBe('es-CO');

    fireEvent.touchStart(portuguese);
    expect(screen.getByRole('status').textContent).toBe('Oi!');
    expect(root.getAttribute('data-active')).toBe('pt-BR');
  });

  it('escolhe ao tocar ou apertar Enter no botão', () => {
    const onChoose = vi.fn();
    render(<LanguageChooser onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Falo português' }));
    expect(onChoose).toHaveBeenLastCalledWith('pt-BR');
    fireEvent.click(screen.getByRole('button', { name: 'Hablo español' }));
    expect(onChoose).toHaveBeenLastCalledWith('es-CO');
  });

  it('tem botão de pausar animações como a apresentação', () => {
    const onPauseChange = vi.fn();
    const { container } = render(
      <LanguageChooser onChoose={vi.fn()} onPauseChange={onPauseChange} />,
    );
    const root = container.querySelector('.lang-chooser')!;
    const pause = screen.getByRole('button', { name: 'Pausar animações' });
    expect(pause.getAttribute('aria-pressed')).toBe('false');
    expect(root.classList.contains('still')).toBe(false);

    fireEvent.click(pause);
    expect(pause.getAttribute('aria-pressed')).toBe('true');
    expect(root.classList.contains('still')).toBe(true);
    expect(onPauseChange).toHaveBeenLastCalledWith(true);

    fireEvent.click(pause);
    expect(pause.getAttribute('aria-pressed')).toBe('false');
    expect(root.classList.contains('still')).toBe(false);
    expect(onPauseChange).toHaveBeenLastCalledWith(false);
  });

  it('aceita pausa controlada por props', () => {
    const { container } = render(<LanguageChooser paused suggested="pt-BR" onChoose={vi.fn()} />);
    expect(container.querySelector('.lang-chooser')!.classList.contains('still')).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Pausar animações' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      screen.getByRole('button', { name: /Falo português/ }).getAttribute('data-suggested'),
    ).toBe('true');
  });
});
