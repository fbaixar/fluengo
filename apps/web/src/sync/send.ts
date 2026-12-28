import { languageHeaders } from '../language/locale.ts';
// POST /progress/sync e GET /session com os formatos de @fluengo/contracts.
import {
  apiRoutes,
  expectedUserHeader,
  visitHeader,
  apiErrorSchema,
  currentSessionResponseSchema,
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
  | { kind: 'account-changed' }
  | { kind: 'ok'; results: SyncResponse['results'] }
  | { kind: 'aborted' }
  | { kind: 'auth' }
  | { kind: 'rate-limit'; retryAfterMs: number | null }
  | { kind: 'server'; retryAfterMs: number | null }
  | { kind: 'network' }
  | { kind: 'invalid' }
  | { kind: 'invalid-response' };

export type SessionOutcome =
  | { kind: 'user'; userId: string }
  | { kind: 'none' }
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

type Deadline<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'aborted' }
  | { kind: 'timeout' }
  | { kind: 'error'; error: unknown };

/** O tempo limite cobre os cabeçalhos e também a leitura inteira do corpo. */
async function withDeadline<T>(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
  task: (signal: AbortSignal) => Promise<T>,
): Promise<Deadline<T>> {
  if (externalSignal?.aborted) return { kind: 'aborted' };
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  externalSignal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const aborted = new Promise<'aborted'>((resolve) => {
    const fire = () => resolve('aborted');
    if (controller.signal.aborted) fire();
    else controller.signal.addEventListener('abort', fire, { once: true });
  });
  try {
    const work = task(controller.signal).then(
      (value) => ({ kind: 'ok' as const, value }),
      (error: unknown) => ({ kind: 'error' as const, error }),
    );
    const result = await Promise.race([work, aborted.then(() => ({ kind: 'aborted' as const }))]);
    if (result.kind === 'ok') {
      if (externalSignal?.aborted) return { kind: 'aborted' };
      if (timedOut) return { kind: 'timeout' };
      return result;
    }
    if (externalSignal?.aborted) return { kind: 'aborted' };
    if (timedOut) return { kind: 'timeout' };
    if (result.kind === 'error') return result;
    return { kind: 'aborted' };
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', abort);
  }
}

export function createSender(options: {
  send: typeof fetch;
  baseUrl: string;
  timeoutMs: number;
  now: () => number;
}) {
  const { send, baseUrl, timeoutMs, now } = options;

  async function sendSync(
    owner: string,
    request: SyncRequest,
    externalSignal?: AbortSignal,
    visit?: string,
  ): Promise<SendOutcome> {
    const deadline = await withDeadline(
      externalSignal,
      timeoutMs,
      async (signal): Promise<SendOutcome> => {
        let response: Response;
        try {
          response = await send(`${baseUrl}${apiRoutes.sync.path}`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              ...languageHeaders(),
              [expectedUserHeader]: owner,
              ...(visit && { [visitHeader]: visit }),
              'content-type': 'application/json',
              accept: 'application/json',
            },
            body: JSON.stringify(request),
            signal,
          });
        } catch (error) {
          if (signal.aborted) throw error;
          return { kind: 'network' };
        }
        const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'), now());
        if (response.status === 401) return { kind: 'auth' };
        if (response.status === 429) return { kind: 'rate-limit', retryAfterMs };
        if (response.status === 409) {
          const error = apiErrorSchema.safeParse(await response.json().catch(() => undefined));
          if (error.data?.error.code === 'ACCOUNT_CHANGED') return { kind: 'account-changed' };
        }
        if (!response.ok) {
          if (response.status === 408 || response.status >= 500) {
            return { kind: 'server', retryAfterMs };
          }
          return { kind: 'invalid' };
        }
        let body: unknown;
        try {
          body = await response.json();
        } catch (error) {
          if (signal.aborted) throw error;
          return { kind: 'invalid-response' };
        }
        const parsed = syncResponseSchema.safeParse(body);
        if (!parsed.success) return { kind: 'invalid-response' };
        return { kind: 'ok', results: parsed.data.results };
      },
    );
    if (deadline.kind === 'ok') return deadline.value;
    if (deadline.kind === 'aborted') return { kind: 'aborted' };
    return { kind: 'network' };
  }

  async function checkSession(externalSignal?: AbortSignal): Promise<SessionOutcome> {
    const deadline = await withDeadline(
      externalSignal,
      timeoutMs,
      async (signal): Promise<SessionOutcome> => {
        let response: Response;
        try {
          response = await send(`${baseUrl}${apiRoutes.currentSession.path}`, {
            method: 'GET',
            credentials: 'same-origin',
            headers: { ...languageHeaders(), accept: 'application/json' },
            signal,
          });
        } catch (error) {
          if (signal.aborted) throw error;
          return { kind: 'network' };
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
        } catch (error) {
          if (signal.aborted) throw error;
          return { kind: 'invalid-response' };
        }
        const parsed = currentSessionResponseSchema.safeParse(body);
        if (!parsed.success) return { kind: 'invalid-response' };
        if (!parsed.data.user) return { kind: 'none' };
        return { kind: 'user', userId: parsed.data.user.id };
      },
    );
    if (deadline.kind === 'ok') return deadline.value;
    if (deadline.kind === 'aborted') return { kind: 'aborted' };
    return { kind: 'network' };
  }

  return { sendSync, checkSession };
}
