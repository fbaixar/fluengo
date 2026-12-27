// Pedido de código em andamento, para retomar o passo do código. Só o pedido, o e-mail e o
// prazo: código e senha nunca são gravados.
import type { PendingCodeRequest } from '../account/CodeFlow.tsx';

export function codeRequest(purpose: 'register' | 'reset', storage?: Storage) {
  const key = `fluengo.request.${purpose}`;
  const device = () => storage ?? window.localStorage;
  return {
    read(): PendingCodeRequest | null {
      try {
        const saved = JSON.parse(device().getItem(key) ?? 'null') as PendingCodeRequest | null;
        const { requestId, email, deadline } = saved ?? {};
        return typeof requestId === 'string' &&
          typeof email === 'string' &&
          typeof deadline === 'number'
          ? { requestId, email, deadline }
          : null;
      } catch {
        return null;
      }
    },
    save(request: PendingCodeRequest | null) {
      try {
        if (!request) return device().removeItem(key);
        const { requestId, email, deadline } = request;
        device().setItem(key, JSON.stringify({ requestId, email, deadline }));
      } catch {
        // Sem armazenamento, o pedido vale só enquanto a tela estiver aberta.
      }
    },
  };
}
