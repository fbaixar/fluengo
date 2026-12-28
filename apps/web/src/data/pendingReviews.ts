import { copy } from '../language/messages/data.ts';
// Que respostas de revisão da conta ainda não saíram do aparelho. A interface do envio só conta as
// pendências, sem dizer quais são; então quem enfileira a resposta anota aqui o item.
// A anotação vale até a fila da conta esvaziar ou o servidor recusar o evento. Enquanto outro
// registro estiver na fila, uma resposta já aceita continua anotada: o item só demora a voltar.
import type { CourseId } from '@fluengo/contracts';
import type { Sync } from '../sync/index.ts';

const prefix = 'fluengo.review.held.';

interface Held {
  course: CourseId;
  itemId: string;
}

export function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function pendingReviews(sync: Sync, userId: string, storage: Storage | undefined) {
  const owned = `${prefix}${encodeURIComponent(userId)}.`;
  /** O que o aparelho não deixou gravar vale enquanto a página estiver aberta. */
  const memory = new Map<string, Held>();

  function read(): Map<string, Held> {
    const found = new Map(memory);
    try {
      for (let index = 0; index < (storage?.length ?? 0); index++) {
        const key = storage!.key(index);
        if (!key?.startsWith(owned)) continue;
        const value = JSON.parse(storage!.getItem(key) ?? 'null') as Held | null;
        if (value) found.set(key.slice(owned.length), value);
      }
    } catch {
      // Sem leitura, fica o que está na memória.
    }
    return found;
  }

  function drop(eventId: string) {
    memory.delete(eventId);
    try {
      storage?.removeItem(owned + eventId);
    } catch {
      // A anotação sai na próxima consulta.
    }
  }

  return {
    add(eventId: string, held: Held) {
      try {
        if (!storage) throw new Error(copy().semArmazenamento);
        storage.setItem(owned + eventId, JSON.stringify(held));
      } catch {
        memory.set(eventId, held);
      }
    },
    /** Itens do curso que têm resposta esperando envio. */
    items(course: CourseId): Set<string> {
      // Logo depois de recarregar, o envio ainda não sabe de quem é a conta e contaria zero.
      sync.setAccount(userId === 'guest' ? null : userId);
      const drained = sync.getState().pending === 0;
      const rejected = new Set(sync.rejectedEvents().map((event) => event.eventId));
      const items = new Set<string>();
      for (const [eventId, held] of read()) {
        if (drained || rejected.has(eventId)) drop(eventId);
        else if (held.course === course) items.add(held.itemId);
      }
      return items;
    },
  };
}
