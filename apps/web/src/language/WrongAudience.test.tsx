// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WrongAudience } from './WrongAudience.tsx';

afterEach(cleanup);

describe('WrongAudience', () => {
  it('avisa em português e oferece trocar de idioma ou ver os meus cursos', () => {
    const onSwitchLanguage = vi.fn();
    const onSeeMyCourses = vi.fn();
    const { container } = render(
      <WrongAudience
        current="pt-BR"
        courseFrom="es-CO"
        onSwitchLanguage={onSwitchLanguage}
        onSeeMyCourses={onSeeMyCourses}
      />,
    );
    expect(container.querySelector('.lang-wrong')?.getAttribute('lang')).toBe('pt-BR');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Este curso é para quem fala espanhol' }),
    ).toBeTruthy();
    expect(screen.getByText(/progresso de cada curso continua guardado/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar para espanhol' }));
    expect(onSwitchLanguage).toHaveBeenCalledWith('es-CO');
    fireEvent.click(screen.getByRole('button', { name: 'Ver os meus cursos' }));
    expect(onSeeMyCourses).toHaveBeenCalledTimes(1);
  });

  it('avisa em espanhol e oferece cambiar de idioma ou ver mis cursos', () => {
    const onSwitchLanguage = vi.fn();
    const onSeeMyCourses = vi.fn();
    const { container } = render(
      <WrongAudience
        current="es-CO"
        courseFrom="pt-BR"
        onSwitchLanguage={onSwitchLanguage}
        onSeeMyCourses={onSeeMyCourses}
      />,
    );
    expect(container.querySelector('.lang-wrong')?.getAttribute('lang')).toBe('es-CO');
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Este curso es para quienes hablan portugués',
      }),
    ).toBeTruthy();
    expect(screen.getByText(/progreso de cada curso sigue guardado/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar a portugués' }));
    expect(onSwitchLanguage).toHaveBeenCalledWith('pt-BR');
    fireEvent.click(screen.getByRole('button', { name: 'Ver mis cursos' }));
    expect(onSeeMyCourses).toHaveBeenCalledTimes(1);
  });

  it('não aparece quando o curso é do público atual', () => {
    const { container } = render(
      <WrongAudience
        current="pt-BR"
        courseFrom="pt-BR"
        onSwitchLanguage={vi.fn()}
        onSeeMyCourses={vi.fn()}
      />,
    );
    expect(container.textContent).toBe('');
  });
});
