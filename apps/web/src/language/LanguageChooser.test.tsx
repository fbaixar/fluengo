// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageChooser } from './LanguageChooser.tsx';

function setReducedMotion(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? matches : false,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('LanguageChooser', () => {
  it('pergunta em português e espanhol, cada opção no próprio idioma e com desenho próprio', () => {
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
    const bubbles = [...container.querySelectorAll('.lang-bubble')].map((node) => node.textContent);
    expect(bubbles).toEqual(['Oi!', '¡Hola!']);
    expect(container.querySelector('.lang-option__art')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('.lang-art-mark')).toHaveLength(2);
  });

  it('tem um único logotipo com nome acessível, sem imagem repetida', () => {
    const { container } = render(<LanguageChooser onChoose={vi.fn()} />);
    expect(screen.getAllByRole('img', { name: 'Fluengo' })).toHaveLength(1);
    expect(container.querySelector('.lang-logo')?.getAttribute('role')).toBe('img');
    expect(container.querySelectorAll('.lang-logo img')).toHaveLength(2);
    for (const image of container.querySelectorAll('.lang-logo img')) {
      expect(image.getAttribute('alt')).toBe('');
      expect(image.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('pré-destaca a sugestão no idioma da opção, sem escolher nem anunciar como selecionada', () => {
    const onChoose = vi.fn();
    const { rerender } = render(<LanguageChooser suggested="pt-BR" onChoose={onChoose} />);
    const portuguese = screen.getByRole('button', { name: /Falo português/ });
    const spanish = screen.getByRole('button', { name: 'Hablo español' });
    expect(portuguese.getAttribute('data-suggested')).toBe('true');
    expect(spanish.hasAttribute('data-suggested')).toBe(false);
    expect(portuguese.hasAttribute('aria-pressed')).toBe(false);
    const hintPt = screen.getByText('Sugerido para você');
    expect(hintPt.getAttribute('lang')).toBe('pt-BR');
    expect(portuguese.contains(hintPt)).toBe(true);

    rerender(<LanguageChooser suggested="es-CO" onChoose={onChoose} />);
    const hintEs = screen.getByText('Sugerido para ti');
    expect(hintEs.getAttribute('lang')).toBe('es-CO');
    expect(screen.getByRole('button', { name: /Hablo español/ }).contains(hintEs)).toBe(true);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('ao focar ou tocar uma opção, o Flui cumprimenta uma vez no idioma e a floresta reage', () => {
    const { container } = render(<LanguageChooser onChoose={vi.fn()} />);
    const root = container.querySelector('.lang-chooser')!;
    const portuguese = screen.getByRole('button', { name: 'Falo português' });
    const spanish = screen.getByRole('button', { name: 'Hablo español' });

    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    expect(status.children).toHaveLength(0);
    fireEvent.pointerEnter(portuguese);
    expect(status).toBe(screen.getByRole('status'));
    expect(status.textContent).toBe('Oi!');
    expect(status.children).toHaveLength(0);
    expect(status.getAttribute('lang')).toBe('pt-BR');
    expect(root.getAttribute('data-active')).toBe('pt-BR');

    // Os demais eventos do mesmo toque não reiniciam a saudação.
    fireEvent.pointerDown(portuguese);
    fireEvent.touchStart(portuguese);
    fireEvent.focus(portuguese);
    expect(screen.getByRole('status')).toBe(status);
    expect(status.textContent).toBe('Oi!');

    fireEvent.pointerDown(spanish);
    expect(screen.getByRole('status')).toBe(status);
    expect(status.textContent).toBe('¡Hola!');
    expect(status.getAttribute('lang')).toBe('es-CO');
    expect(root.getAttribute('data-active')).toBe('es-CO');

    fireEvent.touchStart(portuguese);
    expect(screen.getByRole('status')).toBe(status);
    expect(status.textContent).toBe('Oi!');
    expect(root.getAttribute('data-active')).toBe('pt-BR');
  });

  it('ao escolher, mostra “Vamos!” por até 360 ms antes de chamar onChoose', () => {
    vi.useFakeTimers();
    setReducedMotion(false);
    const onChoose = vi.fn();
    const { container } = render(<LanguageChooser onChoose={onChoose} />);
    const portuguese = screen.getByRole('button', { name: 'Falo português' });

    fireEvent.click(portuguese);
    expect(onChoose).not.toHaveBeenCalled();
    expect(portuguese.getAttribute('data-chosen')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe('Vamos!');
    expect(screen.getByRole('status').getAttribute('lang')).toBe('pt-BR');
    expect(container.querySelector('.lang-chooser')?.getAttribute('data-speech')).toBe('go');

    fireEvent.click(portuguese);
    act(() => vi.advanceTimersByTime(359));
    expect(onChoose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith('pt-BR');
  });

  it('também diz “¡Vamos!” em espanhol antes de escolher', () => {
    vi.useFakeTimers();
    setReducedMotion(false);
    const onChoose = vi.fn();
    render(<LanguageChooser onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hablo español' }));
    expect(screen.getByRole('status').textContent).toBe('¡Vamos!');
    expect(screen.getByRole('status').getAttribute('lang')).toBe('es-CO');
    act(() => vi.advanceTimersByTime(360));
    expect(onChoose).toHaveBeenCalledWith('es-CO');
  });

  it('toque em duas opções seguidas escolhe só a primeira', () => {
    vi.useFakeTimers();
    setReducedMotion(false);
    const onChoose = vi.fn();
    const { container } = render(<LanguageChooser onChoose={onChoose} />);
    const portuguese = screen.getByRole('button', { name: 'Falo português' });
    const spanish = screen.getByRole('button', { name: 'Hablo español' });

    fireEvent.click(portuguese);
    fireEvent.click(spanish);
    expect(onChoose).not.toHaveBeenCalled();
    expect(portuguese.getAttribute('data-chosen')).toBe('true');
    expect(spanish.hasAttribute('data-chosen')).toBe(false);
    expect(screen.getByRole('status').textContent).toBe('Vamos!');
    expect(screen.getByRole('status').getAttribute('lang')).toBe('pt-BR');
    expect(container.querySelector('.lang-chooser')?.getAttribute('data-active')).toBe('pt-BR');

    act(() => vi.advanceTimersByTime(360));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith('pt-BR');
  });

  it('desmontar antes do atraso cancela a escolha', () => {
    vi.useFakeTimers();
    setReducedMotion(false);
    const onChoose = vi.fn();
    const { unmount } = render(<LanguageChooser onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hablo español' }));
    unmount();
    act(() => vi.advanceTimersByTime(360));
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('com movimento reduzido, escolher chama onChoose na hora', () => {
    setReducedMotion(true);
    const onChoose = vi.fn();
    render(<LanguageChooser onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hablo español' }));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith('es-CO');
  });

  it('tem botão de pausar bilíngue com nome acessível nos dois idiomas', () => {
    const onPauseChange = vi.fn();
    const { container } = render(
      <LanguageChooser onChoose={vi.fn()} onPauseChange={onPauseChange} />,
    );
    const root = container.querySelector('.lang-chooser')!;
    const pause = screen.getByRole('button', {
      name: 'Pausar animações / Pausar animaciones',
    });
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

  it('aceita pausa controlada por props e não atrasa a escolha pausada', () => {
    setReducedMotion(false);
    const onChoose = vi.fn();
    const { container } = render(<LanguageChooser paused suggested="pt-BR" onChoose={onChoose} />);
    expect(container.querySelector('.lang-chooser')!.classList.contains('still')).toBe(true);
    expect(
      screen
        .getByRole('button', { name: 'Pausar animações / Pausar animaciones' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(
      screen.getByRole('button', { name: /Falo português/ }).getAttribute('data-suggested'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Falo português/ }));
    expect(onChoose).toHaveBeenCalledWith('pt-BR');
  });
});
