// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyLocale } from '../language/locale.ts';
import { CountrySelect, ProfileFields } from './ProfileFields.tsx';

afterEach(() => {
  cleanup();
  applyLocale(null);
  localStorage.clear();
});

describe('lista de países', () => {
  it('vem em ordem alfabética com Brasil e Colômbia primeiro, em português', () => {
    applyLocale('pt-BR');
    render(<CountrySelect id="pais" value={null} onChange={() => {}} />);
    const select = screen.getByLabelText('País (opcional)') as HTMLSelectElement;
    const options = Array.from(select.options).map((option) => ({
      value: option.value,
      name: option.textContent,
    }));
    expect(options[0]).toEqual({ value: '', name: 'Prefiro não dizer' });
    expect(options.slice(1, 3)).toEqual([
      { value: 'BR', name: 'Brasil' },
      { value: 'CO', name: 'Colômbia' },
    ]);
    const rest = options.slice(3).map((option) => option.name!);
    expect(rest.length).toBeGreaterThan(150);
    const sorted = [...rest].sort((a, b) =>
      new Intl.Collator('pt-BR', { sensitivity: 'base' }).compare(a, b),
    );
    expect(rest).toEqual(sorted);
    expect(new Set(options.map((option) => option.value)).size).toBe(options.length);
  });

  it('traduz os nomes no idioma da tela', () => {
    applyLocale('es-CO');
    render(<CountrySelect id="pais" value={null} onChange={() => {}} />);
    const select = screen.getByLabelText('País (opcional)') as HTMLSelectElement;
    expect(select.options[0]!.textContent).toBe('Prefiero no decirlo');
    expect(select.options[1]!.textContent).toBe('Brasil');
    expect(select.options[2]!.textContent).toBe('Colombia');
    const rest = Array.from(select.options)
      .slice(3)
      .map((option) => option.textContent!);
    const sorted = [...rest].sort((a, b) =>
      new Intl.Collator('es-CO', { sensitivity: 'base' }).compare(a, b),
    );
    expect(rest).toEqual(sorted);
  });

  it('devolve o código válido do contrato ou nulo para "prefiro não dizer"', () => {
    applyLocale('pt-BR');
    const onChange = vi.fn();
    render(<CountrySelect id="pais" value={null} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('País (opcional)'), { target: { value: 'CO' } });
    expect(onChange).toHaveBeenLastCalledWith('CO');
    fireEvent.change(screen.getByLabelText('País (opcional)'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

function Fields() {
  const [value, setValue] = useState<{ country: string | null; community: boolean }>({
    country: null,
    community: false,
  });
  return (
    <ProfileFields
      idPrefix="teste"
      {...value}
      onChange={(country, community) => setValue({ country, community })}
    />
  );
}

describe('campos de comunidade', () => {
  it('começa desmarcado e explica o que os outros veem', () => {
    applyLocale('pt-BR');
    render(<Fields />);
    const box = screen.getByRole('checkbox', {
      name: /Quero aparecer no ranking e nas dúvidas/,
    }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(screen.getByText(/Os outros veem o nome do seu Flui/)).toBeTruthy();
    fireEvent.click(box);
    expect(box.checked).toBe(true);
  });
});
