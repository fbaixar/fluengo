import { expect, it } from 'vitest';
import {
  achievementList,
  fluiDisplayName,
  parseFluiName,
  shopCatalog,
  shopCatalogFor,
} from './index.ts';

it('mantém ids e regras ao traduzir', () => {
  expect(fluiDisplayName(null)).toBe('Meu-Flui');
  expect(fluiDisplayName(null, 'es-CO')).toBe('Mi-Flui');
  expect(achievementList([], 'es-CO')[0]?.title).toBe('Primera lección');
  expect(shopCatalogFor()).toEqual(shopCatalog);
  const translated = shopCatalogFor('es-CO');
  expect(translated).toHaveLength(shopCatalog.length);
  translated.forEach(({ name, description, ...rules }, i) => {
    expect(name.trim()).not.toBe('');
    expect(description.trim()).not.toBe('');
    expect(description).not.toBe(shopCatalog[i]?.description);
    expect(shopCatalog[i]).toMatchObject(rules);
  });
});
it.each(['pt-BR', 'es-CO'] as const)('filtra palavras inteiras em %s', (locale) => {
  for (const name of [
    'Cunha',
    'Mariana',
    'Concha',
    'Marisol',
    'Camilo',
    'Amparo',
    'Armando',
    'Luz María',
  ])
    expect(parseFluiName(name, locale).ok).toBe(true);
  for (const name of ['Hijuépútas', 'Gonorreas', 'PENDEJOS', 'Carálho', 'filhodaputa', 'Márica'])
    expect(parseFluiName(name, locale)).toMatchObject({
      reason: 'offensive',
      message:
        locale === 'es-CO'
          ? '¿Qué tal otro nombre para tu polluelo?'
          : 'Que tal outro nome para o seu filhote?',
    });
});
