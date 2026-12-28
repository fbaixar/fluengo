import { copy } from '../language/messages/data.ts';
// Compra, comida, roupa e nome da conta. Sem resposta do servidor não se sabe se valeu: o mesmo
// pedido é repetido, com o mesmo `eventId` e `occurredAt`, também depois de recarregar a página.
import type { ErrorCode } from '@fluengo/contracts';
import { ApiFailure } from '../api/client.ts';
import { uuid } from '../storage/guest.ts';

const prefix = 'fluengo.command.';
type Command = { eventId: string; occurredAt: string };
/** Com estes códigos o pedido não foi decidido. */
const undecided: ErrorCode[] = [
  'INTERNAL_ERROR',
  'RATE_LIMITED',
  'UNAUTHENTICATED',
  'ACCOUNT_CHANGED',
];
const answered = (error: unknown) =>
  error instanceof ApiFailure && !!error.code && !undecided.includes(error.code);

export function pendingCommands(userId: string, storage: Storage | undefined) {
  /** O que o aparelho não deixou gravar vale enquanto a página estiver aberta. */
  const memory = new Map<string, string>();
  const keyOf = (slot: string) => `${prefix}${encodeURIComponent(userId)}.${slot}`;

  function read(key: string): string | null {
    try {
      return memory.get(key) ?? storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  function write(key: string, value: string) {
    try {
      if (!storage) throw new Error(copy().semArmazenamento);
      storage.setItem(key, value);
      memory.delete(key);
    } catch {
      memory.set(key, value);
    }
  }
  function drop(key: string) {
    memory.delete(key);
    try {
      storage?.removeItem(key);
    } catch {
      // Sobrando, o próximo toque repete um pedido que o servidor já reconhece.
    }
  }

  /**
   * `slot` diz qual ação é (comprar tal item, vestir tal categoria): um pedido diferente no mesmo
   * lugar substitui o que ficou sem resposta.
   */
  async function once<T extends object>(
    slot: string,
    args: T,
    send: (body: T & Command, owner: string) => Promise<unknown>,
  ) {
    const key = keyOf(slot);
    let body: (T & Command) | undefined;
    try {
      const saved = JSON.parse(read(key) ?? 'null') as { args: string; body: T & Command } | null;
      if (saved?.args === JSON.stringify(args)) body = saved.body;
    } catch {
      // Anotação estragada: vira um pedido novo.
    }
    body ??= { ...args, eventId: uuid(), occurredAt: new Date().toISOString() };
    write(key, JSON.stringify({ args: JSON.stringify(args), body }));
    try {
      await send(body, userId);
    } catch (error) {
      if (answered(error)) drop(key);
      throw error;
    }
    drop(key);
  }
  return { once, forget: (slot: string) => drop(keyOf(slot)) };
}
