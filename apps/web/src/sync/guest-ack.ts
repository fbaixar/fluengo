// O armazenamento do visitante (`apps/web/src/storage/guest.ts`) não expõe remoção de
// eventos confirmados. Como a pasta storage não é desta tarefa, aqui só tiramos do registro
// do visitante o `eventId` que o servidor confirmou, preservando o resto do conteúdo.
export const guestStorageKey = 'fluengo.guest.v1';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `false` quando gravar falhou; o confirmado fica marcado para não ser reenviado. */
export function removeGuestEvent(storage: Storage | undefined, eventId: string): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(guestStorageKey);
    if (!raw) return true;
    const saved: unknown = JSON.parse(raw);
    if (!isObject(saved) || !Array.isArray(saved.events)) return true;
    const before = saved.events.length;
    const events = saved.events.filter((item) => !(isObject(item) && item.eventId === eventId));
    if (events.length === before) return true;
    storage.setItem(guestStorageKey, JSON.stringify({ ...saved, events }));
    return true;
  } catch {
    return false;
  }
}
