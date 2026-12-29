// @vitest-environment jsdom
import type { Person } from '@fluengo/contracts';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale } from '../language/locale.ts';
import { PersonBadge } from './Person.tsx';

const person: Person = {
  publicId: 'FL-2ABCDE',
  fluiName: 'Luna-Flui',
  initial: 'L',
  country: 'BR',
  badges: [
    { kind: 'gold', language: 'en', week: '2026-12-28', weekNumber: 53 },
    { kind: 'teacher', language: 'es', week: '2026-12-21', weekNumber: 52 },
    { kind: 'full-week', language: null, week: '2026-12-14', weekNumber: 51 },
  ],
};

afterEach(() => {
  cleanup();
  applyLocale(null);
  localStorage.clear();
});

describe('PersonBadge', () => {
  it('mostra inicial, nome do Flui, ID público, bandeira com país acessível e selos', () => {
    applyLocale('pt-BR');
    render(<PersonBadge person={person} />);
    expect(screen.getByText('L')).toBeTruthy();
    expect(screen.getByText('Luna-Flui')).toBeTruthy();
    expect(screen.getByText('FL-2ABCDE')).toBeTruthy();
    const flag = screen.getByRole('img', { name: 'Brasil' });
    expect(flag.getAttribute('src')).toBe('/flags/BR.svg');
    expect(screen.getByRole('img', { name: 'Ouro da semana 53 · Inglês' })).toBeTruthy();
    expect(
      screen.getByRole('img', { name: 'Melhor professor · semana 52 · Espanhol' }),
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Semana completa · semana 51' })).toBeTruthy();
  });

  it('traduz país e selos na tela em espanhol', () => {
    applyLocale('es-CO');
    render(<PersonBadge person={{ ...person, country: 'CO' }} />);
    expect(screen.getByRole('img', { name: 'Colombia' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Oro de la semana 53 · Inglés' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Mejor profe · semana 52 · Español' })).toBeTruthy();
  });

  it('mostra "Alguém do Fluengo" quando a pessoa saiu e só o ID quando não há nome do Flui', () => {
    const { rerender } = render(<PersonBadge person={null} />);
    expect(screen.getByText('Alguém do Fluengo')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();

    rerender(
      <PersonBadge
        person={{ ...person, fluiName: null, initial: 'F', country: null, badges: [] }}
      />,
    );
    const badge = screen.getByText('FL-2ABCDE').closest('.person-badge') as HTMLElement;
    expect(within(badge).getAllByText('FL-2ABCDE')).toHaveLength(1);
    expect(screen.queryByRole('img')).toBeNull();
  });
});
