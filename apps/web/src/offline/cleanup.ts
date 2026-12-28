// Apaga do aparelho a cópia pública e as chaves antigas de cursos.
export const legacyCoursePrefix = 'fluengo.course.v1.';
export const legacyCatalogCache = 'fluengo-public-v1';

export function clearLegacyStorage(storage: Storage | undefined = undefined): void {
  const device =
    storage ??
    (() => {
      try {
        return typeof window === 'undefined' ? undefined : window.localStorage;
      } catch {
        return undefined;
      }
    })();
  if (!device) return;
  const legacy: string[] = [];
  try {
    for (let index = 0; index < device.length; index++) {
      const key = device.key(index);
      if (key?.startsWith(legacyCoursePrefix)) legacy.push(key);
    }
  } catch {
    return;
  }
  for (const key of legacy) {
    try {
      device.removeItem(key);
    } catch {
      // Sem armazenamento, não há chave antiga para tirar.
    }
  }
}

export async function clearLegacyCaches(
  cacheStorage: Pick<CacheStorage, 'delete'> | undefined = undefined,
): Promise<void> {
  const caches =
    cacheStorage ??
    (() => {
      try {
        return typeof globalThis.caches === 'undefined' ? undefined : globalThis.caches;
      } catch {
        return undefined;
      }
    })();
  await caches?.delete(legacyCatalogCache).catch(() => false);
}
