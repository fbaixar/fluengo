// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageSwitch } from './LanguageSwitch.tsx';

afterEach(cleanup);

describe('LanguageSwitch', () => {
  it('em português mostra o idioma atual e confirma antes de trocar', () => {
    const onChange = vi.fn();
    const { container } = render(<LanguageSwitch current="pt-BR" onChange={onChange} />);
    expect(container.querySelector('.lang-switch')?.getAttribute('lang')).toBe('pt-BR');
    expect(screen.getByRole('group', { name: 'Idioma que você fala' }).getAttribute('lang')).toBe(
      'pt-BR',
    );
    expect(screen.getByText('Português').getAttribute('lang')).toBe('pt-BR');
    const toggle = screen.getByRole('button', { name: 'Trocar idioma' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(
      screen.getByText('Trocar para espanhol? O progresso de cada curso fica guardado.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(
      screen.queryByText('Trocar para espanhol? O progresso de cada curso fica guardado.'),
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Trocar idioma' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('es-CO');
    expect(
      screen.queryByText('Trocar para espanhol? O progresso de cada curso fica guardado.'),
    ).toBeNull();
  });

  it('em espanhol mostra o idioma atual e confirma antes de trocar', () => {
    const onChange = vi.fn();
    const { container } = render(<LanguageSwitch current="es-CO" onChange={onChange} />);
    expect(container.querySelector('.lang-switch')?.getAttribute('lang')).toBe('es-CO');
    expect(screen.getByRole('group', { name: 'Idioma que hablas' }).getAttribute('lang')).toBe(
      'es-CO',
    );
    expect(screen.getByText('Español').getAttribute('lang')).toBe('es-CO');
    const toggle = screen.getByRole('button', { name: 'Cambiar idioma' });
    fireEvent.click(toggle);
    expect(
      screen.getByText('¿Cambiar a portugués? El progreso de cada curso se guarda.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar idioma' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar' }));
    expect(onChange).toHaveBeenCalledWith('pt-BR');
  });
});
