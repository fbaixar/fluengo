import { ledgerEntrySchema } from '@fluengo/contracts';
import { expect, it } from 'vitest';
import {
  achievementList,
  fluiDisplayName,
  fluiState,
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
it('explica os separadores em espanhol', () => {
  expect(parseFluiName('Ana2', 'es-CO')).toMatchObject({
    reason: 'characters',
    message: 'Usa solo letras. Entre ellas puede ir un espacio o un guion.',
  });
});

it('lê um nome salvo antes da ampliação do filtro', () => {
  const entry = ledgerEntrySchema.parse({
    kind: 'name',
    name: 'Pirobo',
    eventId: 'n1',
    day: '2026-03-01',
    occurredAt: '2026-03-01T12:00:00Z',
  });
  expect(fluiState([entry]).displayName).toBe('Pirobo-Flui');
});

it.each(['pt-BR', 'es-CO'] as const)(
  'aceita nomes, sobrenomes, comidas e bichos em %s',
  (locale) => {
    const names = [
      'João José Ana-Clara Cássia Lívia Caio Júlia Antônio Chico Zeca Bia Conceição',
      'Begoña Íñigo Maricarmen Lucía Andrés Rocío Sofía Jesús Pilar Paco María José',
      'Cunha Vergara Vargas Carvalho Pinto Barros Campos Peña Muñoz Cabrera Cordero Putumayo',
      'Pão Queijo Açaí Coxinha Cuscuz Pipoca Paçoca Manga Caju Arroz Feijão Banana',
      'Arepa Queso Huevo Huevos Pollo Chorizo Papa Yuca Pan Cono Conos Coco Tamal',
      'Gato Cão Cachorro Cadela Raposa Coelho Pato Galo Canário Pinguim Coruja Tatu',
      'Perro Perra Zorro Zorra Conejo Gallo Pollito Oso Loro Burro Tigre Ardilla',
    ].flatMap((line) => line.split(' '));
    for (const name of names) expect(parseFluiName(name, locale).ok, name).toBe(true);
  },
);

it.each(['pt-BR', 'es-CO'] as const)('recusa variantes em espanhol em %s', (locale) => {
  const words = [
    'Coño Coños CÓÑOS Vergas Culo Culos Güevón Guevon Güevona Güevones Güevonas',
    'Huevón Huevona Huevones Huevonas Pirobo Piroba Pirobos Pirobas Culera',
    'Mamagüevo Mamagüevos Mamahuevo Mamahuevos Carechimba Carechimbas',
    'Hijoputas Hijaputas Hijosdeputa Hijasdeputa',
  ].flatMap((line) => line.split(' '));
  for (const name of [
    ...words,
    'Care-chimba',
    'Mama huevo',
    'Coños-Flui',
    'Güevón'.normalize('NFD'),
  ])
    expect(parseFluiName(name, locale), name).toMatchObject({ reason: 'offensive' });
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
