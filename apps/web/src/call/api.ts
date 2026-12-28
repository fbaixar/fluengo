// Cliente das rotas da chamada. Separado do cliente geral porque o pedido pode ser cancelado.
import {
  apiErrorSchema,
  apiRoutes,
  type ConversationRequest,
  type ConversationStatus,
} from '@fluengo/contracts';
import type { z } from 'zod';
import { languageHeaders } from '../language/locale.ts';

export class CallFailure extends Error {
  readonly kind: 'offline' | 'limit' | 'unavailable';
  constructor(kind: CallFailure['kind'], message?: string) {
    super(message ?? '');
    this.kind = kind;
  }
}

const base = import.meta.env?.VITE_API_URL ?? '/api';
const off: ConversationStatus = { enabled: false, maxTurns: 1, maxSeconds: 1 };

export function conversationApi(send: typeof fetch = (...args) => fetch(...args)) {
  async function call<T>(
    route: { method: string; path: string; response: z.ZodType<T> },
    init: { signal: AbortSignal; body?: unknown },
  ): Promise<T> {
    let response: Response;
    try {
      response = await send(`${base}${route.path}`, {
        method: route.method,
        credentials: 'same-origin',
        signal: init.signal,
        ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
        headers: {
          ...languageHeaders(),
          ...(init.body !== undefined && { 'content-type': 'application/json' }),
        },
      });
    } catch {
      // Cancelado por tempo conta como IA que não respondeu; o resto é rede.
      throw new CallFailure(init.signal.aborted ? 'unavailable' : 'offline');
    }
    const json: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const message = apiErrorSchema.safeParse(json).data?.error.message;
      throw new CallFailure(response.status === 429 ? 'limit' : 'unavailable', message);
    }
    const parsed = route.response.safeParse(json);
    if (!parsed.success) throw new CallFailure('unavailable');
    return parsed.data;
  }

  return {
    status: () =>
      call(apiRoutes.conversationStatus, { signal: AbortSignal.timeout(8000) }).catch(() => off),
    turn: (body: ConversationRequest, signal: AbortSignal) =>
      call(apiRoutes.conversationTurn, { signal, body }),
    summary: (body: ConversationRequest, signal: AbortSignal) =>
      call(apiRoutes.conversationSummary, { signal, body }),
  };
}

export const conversation = conversationApi();
