// @vitest-environment jsdom
import { fluiStageSchema, type FluiStage } from '@fluengo/contracts';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Nest } from './Nest.tsx';
import { fluiFixture, fluiFrom, lessonEntry } from './testing.ts';

afterEach(cleanup);

const stageLabels: Record<FluiStage, string> = {
  ovo: 'Ovo',
  filhote: 'Filhote',
  jovem: 'Jovem',
  adulto: 'Adulto',
  guardiao: 'Guardião da Floresta',
};

describe('ninho', () => {
  it('renderiza cada uma das cinco fases', () => {
    for (const stage of fluiStageSchema.options) {
      const flui = fluiFixture({
        stage,
        xp: stage === 'ovo' ? 0 : 20,
        displayName: 'Meu-Flui',
      });
      const { unmount } = render(<Nest flui={flui} />);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
        stage === 'ovo' ? 'Ovo do Flui' : 'Meu-Flui',
      );
      expect(screen.getByText(new RegExp(`^${stageLabels[stage]} · `))).toBeTruthy();
      unmount();
    }
  });

  it('faz carinho e anuncia na região viva', () => {
    const onPat = vi.fn();
    const flui = fluiFrom([lessonEntry()]);
    render(<Nest flui={flui} onPat={onPat} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fazer carinho' }));
    expect(onPat).toHaveBeenCalledTimes(1);
    expect(screen.getByText('♥ Meu-Flui gostou do carinho!')).toBeTruthy();
  });

  it('mostra prévia com o sufixo e grava só o nome aceito', () => {
    const onRename = vi.fn();
    const flui = fluiFrom([lessonEntry()]);
    const { container } = render(<Nest flui={flui} onRename={onRename} />);
    const input = screen.getByLabelText('Escolha o nome do Flui');
    const output = container.querySelector('output');
    expect(output?.textContent).toBe('Meu-Flui');

    fireEvent.change(input, { target: { value: 'carlos' } });
    expect(output?.textContent).toBe('Carlos-Flui');

    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(onRename).toHaveBeenCalledWith('Carlos');
    expect(screen.getByText('Nome salvo.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Carlos-Flui');

    fireEvent.change(input, { target: { value: 'merda' } });
    expect(output?.textContent).toBe('Que tal outro nome para o seu filhote?');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Carlos-Flui');
  });

  it('recusa nome curto sem salvar', () => {
    const onRename = vi.fn();
    const flui = fluiFixture();
    const { container } = render(<Nest flui={flui} onRename={onRename} />);
    const input = screen.getByLabelText('Escolha o nome do Flui');
    fireEvent.change(input, { target: { value: 'x' } });
    expect(container.querySelector('output')?.textContent).toBe(
      'Escolha um nome de 2 a 12 letras.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(onRename).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
  });

  it('oferece comida e veste, decora ou retira o que já é seu', () => {
    const onFeed = vi.fn();
    const onWear = vi.fn();
    const flui = fluiFixture({
      food: { mirtilos: 2 },
      owned: ['bone-caminhada', 'lanterna-ninho'],
      wearing: { chapeu: 'bone-caminhada' },
    });
    render(<Nest flui={flui} onFeed={onFeed} onWear={onWear} />);
    fireEvent.click(screen.getByRole('button', { name: /Oferecer Mirtilos/ }));
    expect(onFeed).toHaveBeenCalledWith('mirtilos');
    fireEvent.click(screen.getByRole('button', { name: 'Retirar Boné de caminhada' }));
    expect(onWear).toHaveBeenLastCalledWith('chapeu', null);
    fireEvent.click(screen.getByRole('button', { name: 'Decorar Lanterna' }));
    expect(onWear).toHaveBeenLastCalledWith('ninho', 'lanterna-ninho');
  });
});
