// POST /progress/sync com os formatos de @fluengo/contracts. O cliente da API não é editado:
// esta tarefa só pode criar arquivos em apps/web/src/sync/.
import {
  apiRoutes,
  syncResponseSchema,
  type SyncEvent,
  type SyncResponse,
} from '@fluengo/contracts';

export interface SyncRequest {
  guest?: boolean;
  timeZone?: string;
  events: SyncEvent[];
}

export type SendOutcome =
  | { kind: 'ok'; results: SyncResponse['results'] }
  | { kind: 'aborted' }
  | { kind: 'auth' }
  | { kind: 'rate-limit'; retryAfterMs: number | null }
  | { kind: 'server'; retryAfterMs: number | null }
  | { kind: 'network' }
  | { kind: 'invalid' }
  | { kind: 'invalid-response' };

export function parseRetryAfter(value: string | null, now: number): number | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return Math.max(0, Math.ceil(Number(trimmed) * 1000));
  }
  const date = Date.parse(trimmed);
  if (!Number.isFinite(date)) return null;
  return Math.max(0, date - now);
}

export function createSender(options: {
  send: typeof fetch;
  baseUrl: string;
  timeoutMs: number;
  now: () => number;
}) {
  const { send, baseUrl, timeoutMs, now } = options;

  return async function sendSync(
    request: SyncRequest,
    externalSignal?: AbortSignal,
  ): Promise<SendOutcome> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) return { kind: 'aborted' };
      externalSignal.addEventListener('abort', abort, { once: true });
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await send(`${baseUrl}${apiRoutes.sync.path}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(request),
        signal: controller.signal,
      });
    } catch {
      if (externalSignal?.aborted) return { kind: 'aborted' };
      // Tempo esgotado também é falha transitória: reenvia com o mesmo eventId.
      return { kind: 'network' };
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abort);
    }

    const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'), now());
    if (response.status === 401) return { kind: 'auth' };
    if (response.status === 429) return { kind: 'rate-limit', retryAfterMs };
    if (!response.ok) {
      if (response.status === 408 || response.status >= 500) {
        return { kind: 'server', retryAfterMs };
      }
      return { kind: 'invalid' };
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { kind: 'invalid-response' };
    }
    const parsed = syncResponseSchema.safeParse(body);
    if (!parsed.success) return { kind: 'invalid-response' };
    return { kind: 'ok', results: parsed.data.results };
  };
}
