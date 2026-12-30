// Conta excluída: sai deste navegador tudo o que estava guardado em nome dela.
import { guestStore } from '../storage/guest.ts';
import { clearStories } from '../stories/reading.ts';
import type { Sync } from '../sync/index.ts';

/** Aviso às outras abas: cada uma tem a própria memória e os próprios rascunhos. */
export const deletedKey = 'fluengo.deleted-account';

/** As chaves por conta trazem o id entre pontos, às vezes com `@` na frente. */
const names = (key: string, owner: string) =>
  key.startsWith('fluengo.') && key.split(/[.@]/).includes(owner);

export function forgetAccount(owner: string, sync: Sync) {
  // Primeiro quem guarda na memória, para nada voltar ao aparelho depois da limpeza.
  sync.forget(owner);
  guestStore.forgetOwner(owner);
  clearStories(owner);
  for (const open of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      const storage = open();
      const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? '');
      for (const key of keys) if (names(key, owner)) storage.removeItem(key);
    } catch {
      // Sem armazenamento, não há o que limpar.
    }
  }
}

export function announceDeleted(owner: string) {
  try {
    localStorage.setItem(deletedKey, owner);
    localStorage.removeItem(deletedKey);
  } catch {
    // Sem armazenamento, não há outra aba para avisar.
  }
}
