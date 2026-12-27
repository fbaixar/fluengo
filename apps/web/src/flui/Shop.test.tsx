// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

  it('compra uma vez só no segundo toque', () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const onBuy = vi.fn();
    render(<Shop flui={fluiFrom(ledger)} shop={shopFrom(ledger)} onBuy={onBuy} onWear={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Boné de caminhada/ }));
    const buy = screen.getByRole('button', { name: 'Comprar · 40 sementes' });
    fireEvent.click(buy);
    fireEvent.click(buy);
    expect(onBuy).toHaveBeenCalledTimes(1);
    expect(onBuy).toHaveBeenCalledWith('bone-caminhada');
    expect(screen.getByText('Compra feita. Saldo de 60 sementes.')).toBeTruthy();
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

  it('quantifica a comida na cesta e oferece ao selecionar', () => {
    const ledger = [lessonEntry({ xp: 100, seeds: 100 })];
    const flui = fluiFrom(ledger);
    const withFood = { ...flui, food: { mirtilos: 2 } };
    const onFeed = vi.fn();
    render(<Shop flui={withFood} shop={shopFrom(ledger)} onWear={vi.fn()} onFeed={onFeed} />);
    expect(screen.getByText('2 na cesta')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Mirtilos/ }));
    fireEvent.click(screen.getByRole('button', { name: /Oferecer · \+1 de carinho/ }));
    expect(onFeed).toHaveBeenCalledWith('mirtilos');
  });
});
