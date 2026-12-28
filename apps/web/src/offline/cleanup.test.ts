import { expect, it } from 'vitest';
import { memoryCaches } from '../testing/cacheStorage.ts';
import { memoryStorage } from '../testing/memory.ts';
import {
  clearLegacyCaches,
  clearLegacyStorage,
  legacyCatalogCache,
  legacyCoursePrefix,
} from './cleanup.ts';

it('apaga as chaves antigas de curso sem mexer no resto do aparelho', () => {
  const storage = memoryStorage();
  storage.setItem(`${legacyCoursePrefix}en`, '{"antigo":true}');
  storage.setItem(`${legacyCoursePrefix}es-CO`, '{"antigo":true}');
  storage.setItem('fluengo.guest.v1', '{"curso":"en"}');
  storage.setItem('fluengo.language', 'pt-BR');
  clearLegacyStorage(storage);
  expect(storage.length).toBe(2);
  expect(storage.getItem('fluengo.guest.v1')).toBe('{"curso":"en"}');
  expect(storage.getItem('fluengo.language')).toBe('pt-BR');
});

it('apaga a cópia pública fluengo-public-v1 e preserva a casca do worker', async () => {
  const storage = memoryCaches();
  await storage.open(legacyCatalogCache);
  await storage.open('fluengo-shell-atual');
  await clearLegacyCaches(storage);
  expect(await storage.keys()).toEqual(['fluengo-shell-atual']);
});
