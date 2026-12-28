// Um pedido de resumo por chamada. O efeito do React pode rodar duas vezes (StrictMode, remontagem)
// e o servidor só faz um: quem chega depois pega o mesmo pedido.
import type { ConversationRequest, ConversationSummary } from '@fluengo/contracts';
import { conversation } from './api.ts';

interface Entry {
  result: Promise<ConversationSummary>;
  controller: AbortController;
  users: number;
  settled: boolean;
}

const requests = new Map<string, Entry>();

export function requestSummary(body: ConversationRequest) {
  let entry = requests.get(body.callId);
  if (!entry) {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 15_000);
    const created: Entry = {
      controller,
      users: 0,
      settled: false,
      result: conversation.summary(body, controller.signal).finally(() => {
        created.settled = true;
        clearTimeout(deadline);
      }),
    };
    entry = created;
    requests.set(body.callId, entry);
  }
  entry.users++;
  const held = entry;
  return {
    result: held.result,
    /** Saiu da tela. Sem ninguém esperando logo em seguida, o pedido é cancelado. */
    release() {
      held.users--;
      queueMicrotask(() => {
        if (held.users > 0 || held.settled) return;
        held.controller.abort();
        requests.delete(body.callId);
      });
    },
  };
}

/** Nova tentativa, só a pedido: esquece o pedido que falhou. */
export const forgetSummary = (callId: string) => void requests.delete(callId);
