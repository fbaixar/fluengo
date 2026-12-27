// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Shop } from './Shop.tsx';
import { fluiFrom, lessonEntry, shopFrom } from './testing.ts';

beforeAll(() => {
  // jsdom não implementa as animações usadas no toque; o componente precisa seguir sem elas.
  Element.prototype.animate ??= function animate() {
    return { cancel() {}, finish() {}, playState: 'finished' } as Animation;
  };
});

afterEach(cleanup);

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe('loja', () => {
  it('mostra a prévia ao escolher, sem comprar nem vestir', () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const onBuy = vi.fn();
    const onWear = vi.fn();
    const onFeed = vi.fn();
    render(
      <Shop
        flui={fluiFrom(ledger)}
        shop={shopFrom(ledger)}
        onBuy={onBuy}
        onWear={onWear}
        onFeed={onFeed}
      />,
    );
    const item = screen.getByRole('button', { name: /Óculos redondos/ });
    fireEvent.click(item);
    expect(screen.getByRole('heading', { level: 2, name: 'Óculos redondos' })).toBeTruthy();
    expect(item.getAttribute('aria-pressed')).toBe('true');
    expect(
      document.querySelector('[data-slot="oculos"][data-item="oculos-redondos"]'),
    ).toBeTruthy();
    expect(onBuy).not.toHaveBeenCalled();
    expect(onWear).not.toHaveBeenCalled();
    expect(onFeed).not.toHaveBeenCalled();
  });

  it('avisa quando faltam sementes e não oferece o botão de compra', () => {
    const ledger = [lessonEntry({ xp: 20, seeds: 20 })];
    render(
      <Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onBuy={vi.fn()} onWear={vi.fn()} />,
    );
    expect(screen.getByText('20 sementes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    expect(screen.getByText('Faltam 20 sementes')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Comprar/ })).toBeNull();
  });

  it('explica a fase e a conquista que ainda faltam', () => {
    const ledger = [lessonEntry({ xp: 20, seeds: 20 })];
    render(
      <Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onBuy={vi.fn()} onWear={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Chapéu de explorador/ }));
    expect(screen.getByText('A partir da fase Adulto')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Gorro de lã/ }));
    expect(screen.getByText('Conquista necessária · 5 lições')).toBeTruthy();
  });

  it('mostra o motivo do item que se ganha, antes e depois de ganhar', () => {
    const before = [lessonEntry({ xp: 20, seeds: 20 })];
    const first = render(
      <Shop flui={fluiFrom(before)} shop={shopFrom(before)} onBuy={vi.fn()} onWear={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Óculos de leitura/ }));
    expect(screen.getByText('Como ganhar · Primeira unidade de inglês')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Comprar/ })).toBeNull();
    first.unmount();

    const earned = [lessonEntry({ xp: 20, seeds: 20, grants: ['oculos-leitura'] })];
    render(
      <Shop flui={fluiFrom(earned)} shop={shopFrom(earned)} onBuy={vi.fn()} onWear={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Óculos de leitura/ }));
    expect(screen.getByText('Você ganhou · Primeira unidade de inglês')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Vestir' })).toBeTruthy();
  });

  it('mostra Comprando…, ignora o segundo toque e só anuncia o saldo novo das props', async () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const purchase = deferred();
    const onBuy = vi.fn(() => purchase.promise);
    const { rerender } = render(
      <Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onBuy={onBuy} onWear={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    const buy = screen.getByRole('button', { name: 'Comprar · 40 sementes' });
    fireEvent.click(buy);
    fireEvent.click(buy);
    expect(onBuy).toHaveBeenCalledTimes(1);
    expect(onBuy).toHaveBeenCalledWith('bone-caminhada');
    expect(screen.getByRole('status').textContent).toBe('Comprando…');
    expect(screen.queryByText(/Compra feita/)).toBeNull();
    expect((buy as HTMLButtonElement).disabled).toBe(true);

    const updated = [lessonEntry({ xp: 100, seeds: 60 })];
    rerender(
      <Shop flui={fluiFrom(updated)} shop={shopFrom(updated)} onBuy={onBuy} onWear={vi.fn()} />,
    );
    expect(screen.getByText('60 sementes')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Comprando…');

    await act(async () => {
      purchase.resolve();
    });
    expect(screen.getByText('Compra feita. Saldo de 60 sementes.')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Comprar · 40 sementes' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('libera o botão de compra quando o sucesso não muda o saldo', async () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const purchase = deferred();
    const onBuy = vi.fn(() => purchase.promise);
    render(<Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onBuy={onBuy} onWear={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    const buy = screen.getByRole('button', { name: 'Comprar · 40 sementes' });
    fireEvent.click(buy);
    await act(async () => {
      purchase.resolve();
    });
    expect(screen.getByText('Compra feita. Saldo de 100 sementes.')).toBeTruthy();
    expect((buy as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(buy);
    expect(onBuy).toHaveBeenCalledTimes(2);
  });

  it('mostra erro e libera o botão quando a compra falha', async () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const onBuy = vi.fn(() => Promise.reject(new Error('falhou')));
    render(<Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onBuy={onBuy} onWear={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    const buy = screen.getByRole('button', { name: 'Comprar · 40 sementes' });
    fireEvent.click(buy);
    expect(await screen.findByText('Não deu para comprar agora. Tente de novo.')).toBeTruthy();
    expect((buy as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(buy);
    await waitFor(() => expect(onBuy).toHaveBeenCalledTimes(2));
  });

  it('veste, decora e retira pelo item selecionado', () => {
    const ledger = [
      lessonEntry({
        xp: 100,
        seeds: 100,
        grants: ['bone-caminhada', 'lanterna-ninho'],
      }),
    ];
    const flui = fluiFrom(ledger);
    const shop = shopFrom(ledger);
    const onWear = vi.fn();
    const { rerender } = render(<Shop flui={flui} shop={shop} onWear={onWear} onBuy={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Vestir' }));
    expect(onWear).toHaveBeenLastCalledWith('chapeu', 'bone-caminhada');

    rerender(
      <Shop
        flui={{ ...flui, wearing: { chapeu: 'bone-caminhada' } }}
        shop={shop}
        onWear={onWear}
        onBuy={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retirar' }));
    expect(onWear).toHaveBeenLastCalledWith('chapeu', null);

    fireEvent.click(screen.getByRole('button', { name: /Lanterna/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Decorar' }));
    expect(onWear).toHaveBeenLastCalledWith('ninho', 'lanterna-ninho');
  });

  it('só confirma vestir ao resolver e ignora o segundo toque', async () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100, grants: ['bone-caminhada'] })];
    const change = deferred();
    const onWear = vi.fn(() => change.promise);
    render(
      <Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onWear={onWear} onBuy={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    const wear = screen.getByRole('button', { name: 'Vestir' });
    fireEvent.click(wear);
    fireEvent.click(wear);
    expect(onWear).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toBe('Um instante…');
    await act(async () => {
      change.resolve();
    });
    expect(screen.getByText('Item em uso.')).toBeTruthy();
    expect((wear as HTMLButtonElement).disabled).toBe(false);
  });

  it('mostra erro e libera o vestir quando falha', async () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100, grants: ['bone-caminhada'] })];
    const onWear = vi.fn(() => Promise.reject(new Error('falhou')));
    render(
      <Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onWear={onWear} onBuy={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    const wear = screen.getByRole('button', { name: 'Vestir' });
    fireEvent.click(wear);
    expect(await screen.findByText('Não deu para mudar o item agora. Tente de novo.')).toBeTruthy();
    expect((wear as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(wear);
    await waitFor(() => expect(onWear).toHaveBeenCalledTimes(2));
  });

  it('quantifica a comida na cesta, oferece e só confirma ao resolver', async () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const flui = fluiFrom(ledger);
    const withFood = { ...flui, food: { mirtilos: 2 }, affection: 5 };
    const feeding = deferred();
    const onFeed = vi.fn(() => feeding.promise);
    const { rerender } = render(
      <Shop
        flui={withFood}
        shop={shopFrom(ledger)}
        onWear={vi.fn()}
        onFeed={onFeed}
        onBuy={vi.fn()}
      />,
    );
    expect(screen.getByText('2 na cesta')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Mirtilos/ }));
    const offer = screen.getByRole('button', { name: /Oferecer · \+1 de carinho/ });
    fireEvent.click(offer);
    fireEvent.click(offer);
    expect(onFeed).toHaveBeenCalledTimes(1);
    expect(onFeed).toHaveBeenCalledWith('mirtilos');
    expect(screen.getByRole('status').textContent).toBe('Um instante…');

    rerender(
      <Shop
        flui={{ ...withFood, food: { mirtilos: 1 }, affection: 6 }}
        shop={shopFrom(ledger)}
        onWear={vi.fn()}
        onFeed={onFeed}
        onBuy={vi.fn()}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe('Um instante…');
    await act(async () => {
      feeding.resolve();
    });
    expect(screen.getByRole('status').textContent).toBe('♥ 6 de carinho');
    expect((offer as HTMLButtonElement).disabled).toBe(false);
  });

  it('mostra erro e libera a oferta quando falha', async () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const flui = { ...fluiFrom(ledger), food: { mirtilos: 1 } };
    const onFeed = vi.fn(() => Promise.reject(new Error('falhou')));
    render(
      <Shop flui={flui} shop={shopFrom(ledger)} onFeed={onFeed} onWear={vi.fn()} onBuy={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Mirtilos/ }));
    const offer = screen.getByRole('button', { name: /Oferecer · \+1 de carinho/ });
    fireEvent.click(offer);
    expect(await screen.findByText('Não deu para oferecer agora. Tente de novo.')).toBeTruthy();
    expect((offer as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(offer);
    await waitFor(() => expect(onFeed).toHaveBeenCalledTimes(2));
  });

  it('sem callbacks, não oferece, não compra nem veste e explica a indisponibilidade', () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100, grants: ['bone-caminhada'] })];
    const flui = { ...fluiFrom(ledger), food: { mirtilos: 1 } };
    const { rerender } = render(<Shop flui={flui} shop={shopFrom(ledger)} />);
    expect(screen.queryByRole('button', { name: /Ninho/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Oferecer/ })).toBeNull();
    expect(screen.getByText('Oferecer indisponível agora.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Comprar mais/ })).toBeNull();
    expect(screen.getByText('Comprar indisponível agora.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Escolha um item para experimentar.');

    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    expect(screen.queryByRole('button', { name: 'Vestir' })).toBeNull();
    expect(screen.getByText('Vestir indisponível agora.')).toBeTruthy();
    expect(screen.queryByText('Item em uso.')).toBeNull();

    rerender(<Shop flui={flui} shop={shopFrom(ledger)} onBuy={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Mirtilos/ }));
    expect(screen.getByRole('button', { name: 'Comprar mais · 10 sementes' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Oferecer/ })).toBeNull();
    expect(screen.getByText('Oferecer indisponível agora.')).toBeTruthy();
  });

  it('sem onBuy, não oferece botão de compra e diz que comprar está indisponível', () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    render(
      <Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onFeed={vi.fn()} onWear={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Óculos redondos/ }));
    expect(screen.queryByRole('button', { name: /Comprar/ })).toBeNull();
    expect(screen.getByText('Comprar indisponível agora.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Escolha um item para experimentar.');
  });

  it('com comida na cesta mostra Oferecer e Comprar mais respeitando blocked e cost', async () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const flui = { ...fluiFrom(ledger), food: { mirtilos: 2 } };
    const onBuy = vi.fn();
    const first = render(
      <Shop flui={flui} shop={shopFrom(ledger)} onBuy={onBuy} onFeed={vi.fn()} onWear={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Mirtilos/ }));
    expect(screen.getByRole('button', { name: /Oferecer · \+1 de carinho/ })).toBeTruthy();
    const more = screen.getByRole('button', { name: 'Comprar mais · 10 sementes' });
    fireEvent.click(more);
    expect(onBuy).toHaveBeenCalledWith('mirtilos');
    expect(await screen.findByText('Compra feita. Saldo de 100 sementes.')).toBeTruthy();
    first.unmount();

    const low = [lessonEntry({ xp: 100, seeds: 5 })];
    render(
      <Shop
        flui={{ ...fluiFrom(low), food: { mirtilos: 1 } }}
        shop={shopFrom(low)}
        onBuy={vi.fn()}
        onFeed={vi.fn()}
        onWear={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Mirtilos/ }));
    expect(screen.getByRole('button', { name: /Oferecer · \+1 de carinho/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Comprar mais/ })).toBeNull();
    expect(screen.getByText('Faltam 5 sementes')).toBeTruthy();
  });
});
