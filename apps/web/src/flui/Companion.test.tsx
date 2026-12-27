// @vitest-environment jsdom
import { fluiStageSchema, type ShopCategory } from '@fluengo/contracts';
import { shopCatalog } from '@fluengo/learning';
import { renderToStaticMarkup } from 'react-dom/server';
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Companion } from './Companion.tsx';
import { ItemArt, hasItemArt, itemArtById } from './itemArt.tsx';

afterEach(cleanup);

it('desenha cada uma das cinco fases', () => {
  for (const stage of fluiStageSchema.options) {
    const { container, unmount } = render(<Companion stage={stage} />);
    const svg = container.querySelector(`svg[data-stage="${stage}"]`);
    expect(svg, stage).toBeTruthy();
    expect(svg?.getAttribute('viewBox')).toBe('-115 0 230 206');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    unmount();
  }
});

it('tem arte para todo item do catálogo e nada além dele', () => {
  const ids = shopCatalog.map((item) => item.id).sort();
  expect(Object.keys(itemArtById).sort()).toEqual(ids);
  for (const id of ids) {
    expect(hasItemArt(id), id).toBe(true);
    const { container, unmount } = render(<ItemArt itemId={id} />);
    const svg = container.querySelector('svg');
    expect(svg, id).toBeTruthy();
    expect(svg?.children.length, id).toBeGreaterThan(0);
    unmount();
    expect(renderToStaticMarkup(<ItemArt itemId={id} />)).toContain('viewBox="-74 -54 148 102"');
  }
});

it('encaixa os 24 itens pelo ID do catálogo, na categoria certa', () => {
  for (const item of shopCatalog) {
    const wearing: Partial<Record<ShopCategory, string>> =
      item.category === 'comida' ? {} : { [item.category]: item.id };
    const { container, unmount } = render(
      <Companion
        stage="filhote"
        wearing={wearing}
        food={item.category === 'comida' ? item.id : null}
      />,
    );
    const slot = container.querySelector(`[data-slot="${item.category}"][data-item="${item.id}"]`);
    expect(slot, item.id).toBeTruthy();
    expect(slot?.children.length, item.id).toBeGreaterThan(0);
    unmount();
  }
});
