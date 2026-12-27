// @vitest-environment jsdom
import { fluiStageSchema, type FluiStage } from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const statusText = () => document.querySelector('.flui-nest__status')?.textContent ?? '';

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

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

  it('faz carinho e só anuncia depois de resolver, ignorando o segundo toque', async () => {
    const patting = deferred();
    const onPat = vi.fn(() => patting.promise);
    const flui = fluiFrom([lessonEntry()]);
    render(<Nest flui={flui} onPat={onPat} />);
    const pat = screen.getByRole('button', { name: 'Fazer carinho' });
    fireEvent.click(pat);
    fireEvent.click(pat);
    expect(onPat).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe('Um instante…');
    await act(async () => {
      patting.resolve();
    });
    expect(screen.getByText('♥ Meu-Flui gostou do carinho!')).toBeTruthy();
    expect((pat as HTMLButtonElement).disabled).toBe(false);
  });

  it('mostra prévia com o sufixo e grava só o nome aceito', async () => {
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
    expect(await screen.findByText('Nome salvo.')).toBeTruthy();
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

  it('só confirma o nome depois de resolver e ignora o segundo toque', async () => {
    const saving = deferred();
    const onRename = vi.fn(() => saving.promise);
    const flui = fluiFixture({ name: 'Pipoca', displayName: 'Pipoca-Flui' });
    render(<Nest flui={flui} onRename={onRename} />);
    const input = screen.getByLabelText('Escolha o nome do Flui');
    fireEvent.change(input, { target: { value: 'Carlos' } });
    const save = screen.getByRole('button', { name: 'Salvar nome' });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(onRename).toHaveBeenCalledWith('Carlos');
    expect(statusText()).toBe('Salvando…');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pipoca-Flui');
    expect((save as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      saving.resolve();
    });
    expect(screen.getByText('Nome salvo.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Carlos-Flui');
    expect((input as HTMLInputElement).value).toBe('Carlos');
    expect((save as HTMLButtonElement).disabled).toBe(false);
  });

  it('se o servidor recusar o nome, volta ao salvo, mantém o digitado e explica', async () => {
    const onRename = vi.fn(() =>
      Promise.reject(
        Object.assign(new Error('NAME_REFUSED'), {
          code: 'NAME_REFUSED',
          message: 'Que tal outro nome para o seu filhote?',
        }),
      ),
    );
    const flui = fluiFixture({ name: 'Pipoca', displayName: 'Pipoca-Flui' });
    render(<Nest flui={flui} onRename={onRename} />);
    const input = screen.getByLabelText('Escolha o nome do Flui') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Carlos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pipoca-Flui');
    expect(await screen.findByText('Que tal outro nome para o seu filhote?')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pipoca-Flui');
    expect(input.value).toBe('Carlos');
    expect(
      (screen.getByRole('button', { name: 'Salvar nome' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('mantém o rascunho e o nome mais novo quando a recusa chega depois de outra prop', async () => {
    const saving = deferred();
    const onRename = vi.fn(() => saving.promise);
    const first = fluiFixture({ name: 'Ana', displayName: 'Ana-Flui' });
    const { rerender } = render(<Nest flui={first} onRename={onRename} />);
    const input = screen.getByLabelText('Escolha o nome do Flui') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Lia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(onRename).toHaveBeenCalledWith('Lia');
    expect(statusText()).toBe('Salvando…');

    rerender(
      <Nest flui={fluiFixture({ name: 'Bia', displayName: 'Bia-Flui' })} onRename={onRename} />,
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bia-Flui');
    expect(input.value).toBe('Lia');

    await act(async () => {
      saving.reject(
        Object.assign(new Error('NAME_REFUSED'), {
          code: 'NAME_REFUSED',
          message: 'Que tal outro nome para o seu filhote?',
        }),
      );
    });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bia-Flui');
    expect(input.value).toBe('Lia');
    expect(await screen.findByText('Que tal outro nome para o seu filhote?')).toBeTruthy();
  });

  it('falha de conexão ao salvar pede para tentar de novo sem sugerir outro nome', async () => {
    const onRename = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    const flui = fluiFixture({ name: 'Ana', displayName: 'Ana-Flui' });
    render(<Nest flui={flui} onRename={onRename} />);
    const input = screen.getByLabelText('Escolha o nome do Flui') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Lia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(
      await screen.findByText('Não deu para salvar o nome agora. Tente de novo.'),
    ).toBeTruthy();
    expect(screen.queryByText('Que tal outro nome para o seu filhote?')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ana-Flui');
    expect(input.value).toBe('Lia');
  });

  it('sem callbacks (visitante sem persistência), não anuncia sucesso e explica o nome indisponível', () => {
    const flui = fluiFixture({
      name: 'Ana',
      displayName: 'Ana-Flui',
      food: { mirtilos: 1 },
      owned: ['bone-caminhada'],
      wearing: {},
    });
    const { container } = render(<Nest flui={flui} />);
    expect(screen.queryByRole('button', { name: 'Fazer carinho' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Oferecer/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Vestir/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Loja/ })).toBeNull();
    const input = screen.getByLabelText('Escolha o nome do Flui') as HTMLInputElement;
    const save = screen.getByRole('button', { name: 'Salvar nome' }) as HTMLButtonElement;
    expect(input.disabled).toBe(true);
    expect(save.disabled).toBe(true);
    expect(screen.getByText('Salvar o nome não está disponível neste aparelho.')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'Lia' } });
    fireEvent.submit(container.querySelector('form')!);
    expect(statusText()).toBe('');
    expect(screen.queryByText('Nome salvo.')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ana-Flui');
  });

  it('sem onStart, o ovo não oferece o botão de começar a estudar', () => {
    render(<Nest flui={fluiFixture({ stage: 'ovo', xp: 0 })} />);
    expect(screen.queryByRole('button', { name: 'Começar a estudar' })).toBeNull();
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

  it('só confirma comida ao resolver, usa o carinho das props e ignora o segundo toque', async () => {
    const feeding = deferred();
    const onFeed = vi.fn(() => feeding.promise);
    const flui = fluiFixture({ food: { mirtilos: 2 }, affection: 5 });
    const { rerender } = render(<Nest flui={flui} onFeed={onFeed} />);
    const offer = screen.getByRole('button', { name: /Oferecer Mirtilos/ });
    fireEvent.click(offer);
    fireEvent.click(offer);
    expect(onFeed).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe('Um instante…');
    rerender(<Nest flui={{ ...flui, food: { mirtilos: 1 }, affection: 6 }} onFeed={onFeed} />);
    expect(statusText()).toBe('Um instante…');
    await act(async () => {
      feeding.resolve();
    });
    expect(statusText()).toBe('♥ 6 de carinho');
    expect((offer as HTMLButtonElement).disabled).toBe(false);
  });

  it('mostra erro e libera a comida e o vestir quando falham', async () => {
    const feeding = deferred();
    const wearing = deferred();
    const onFeed = vi.fn(() => feeding.promise);
    const onWear = vi.fn(() => wearing.promise);
    const flui = fluiFixture({
      food: { mirtilos: 1 },
      owned: ['bone-caminhada'],
      wearing: {},
    });
    render(<Nest flui={flui} onFeed={onFeed} onWear={onWear} />);
    const offer = screen.getByRole('button', { name: /Oferecer Mirtilos/ });
    fireEvent.click(offer);
    feeding.reject(new Error('falhou'));
    expect(await screen.findByText('Não deu para oferecer agora. Tente de novo.')).toBeTruthy();
    expect((offer as HTMLButtonElement).disabled).toBe(false);

    const wear = screen.getByRole('button', { name: 'Vestir Boné de caminhada' });
    fireEvent.click(wear);
    fireEvent.click(wear);
    expect(onWear).toHaveBeenCalledTimes(1);
    wearing.reject(new Error('falhou'));
    expect(await screen.findByText('Não deu para mudar o item agora. Tente de novo.')).toBeTruthy();
    expect((wear as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(wear);
    await waitFor(() => expect(onWear).toHaveBeenCalledTimes(2));
  });

  it('só confirma o item vestido depois de resolver e ignora o segundo toque', async () => {
    const wearing = deferred();
    const onWear = vi.fn(() => wearing.promise);
    const flui = fluiFixture({ owned: ['bone-caminhada'], wearing: {} });
    render(<Nest flui={flui} onWear={onWear} />);
    const wear = screen.getByRole('button', { name: 'Vestir Boné de caminhada' });
    fireEvent.click(wear);
    fireEvent.click(wear);
    expect(onWear).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe('Um instante…');
    await act(async () => {
      wearing.resolve();
    });
    expect(screen.getByText('Item em uso.')).toBeTruthy();
    expect((wear as HTMLButtonElement).disabled).toBe(false);
  });
});
