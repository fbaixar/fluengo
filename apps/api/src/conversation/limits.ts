// Limites em memória, por processo: reiniciar a API zera. Basta para o protótipo.
import { conversationPolicy } from '@fluengo/contracts';
import type { ConversationConfig } from '../config.ts';
import { HttpError, type Message } from '../errors.ts';

/** Folga para a rede no fim dos cinco minutos. */
const graceSeconds = 30;
/** Depois disso a chamada é esquecida. */
const forgetMs = 15 * 60 * 1000;
const hourMs = 60 * 60 * 1000;

interface Call {
  started: number;
  turns: number;
  /** Há pedido no ar: resolve quando ele acaba. */
  busy: Promise<void> | undefined;
  summaries: number;
  summarized: boolean;
}

export type Kind = 'turn' | 'summary';

const refuse = (...message: Message) => new HttpError('RATE_LIMITED', { message });

export function createLimits(config: ConversationConfig, now: () => Date) {
  const calls = new Map<string, Call>();
  const ips = new Map<string, { since: number; count: number }>();
  /** Pedidos de cada conta hoje. */
  const accounts = new Map<string, number>();
  let day = '';
  let today = 0;

  /** Espera o pedido no ar desta chamada acabar, por no máximo `ms`. Sem pedido, volta na hora. */
  async function settled(callId: string, ms: number) {
    const busy = calls.get(callId)?.busy;
    if (!busy) return;
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([busy, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
    clearTimeout(timer);
  }

  /** Reserva um pedido à IA; `done(ok)` libera a chamada. */
  function reserve(kind: Kind, callId: string, who: { ip: string; account: string }) {
    const { ip, account } = who;
    const time = now().getTime();
    for (const [id, call] of calls) if (time - call.started > forgetMs) calls.delete(id);
    for (const [id, window] of ips) if (time - window.since >= hourMs) ips.delete(id);
    const date = now().toISOString().slice(0, 10);
    if (date !== day) {
      [day, today] = [date, 0];
      accounts.clear();
    }

    const known = calls.get(callId);
    const call = known ?? {
      started: time,
      turns: 0,
      busy: undefined,
      summaries: 0,
      summarized: false,
    };
    if (call.busy) throw refuse('Espere o Flui responder.', 'Espera a que Flui responda.');
    if (kind === 'turn') {
      const late = time - call.started > (conversationPolicy.maxSeconds + graceSeconds) * 1000;
      if (late || call.summarized)
        throw refuse('O tempo desta chamada acabou.', 'Se acabó el tiempo de esta llamada.');
      if (call.turns >= config.maxTurns)
        throw refuse('Esta chamada chegou ao fim.', 'Esta llamada llegó a su fin.');
    } else if (!known || call.summarized || call.summaries >= 3) {
      throw refuse(
        'Não há resumo a fazer para esta chamada.',
        'No hay un resumen pendiente para esta llamada.',
      );
    }
    if (today >= config.dailyLimit)
      throw refuse(
        'O Flui já conversou muito hoje. Volte amanhã.',
        'Flui ya conversó mucho hoy. Vuelve mañana.',
      );
    const mine = accounts.get(account) ?? 0;
    if (mine >= config.accountLimit)
      throw refuse(
        'Você já conversou bastante hoje. Volte amanhã.',
        'Ya conversaste bastante hoy. Vuelve mañana.',
      );
    const window = ips.get(ip) ?? { since: time, count: 0 };
    if (window.count >= config.ipLimit)
      throw refuse(
        'Muitas conversas seguidas. Espere um pouco.',
        'Demasiadas conversaciones seguidas. Espera un poco.',
      );

    today++;
    accounts.set(account, mine + 1);
    window.count++;
    ips.set(ip, window);
    if (kind === 'turn') call.turns++;
    else call.summaries++;
    let free = () => {};
    call.busy = new Promise<void>((resolve) => (free = resolve));
    calls.set(callId, call);
    return {
      turnsLeft: config.maxTurns - call.turns,
      done(ok: boolean) {
        call.busy = undefined;
        free();
        if (ok && kind === 'summary') call.summarized = true;
      },
    };
  }

  return { reserve, settled };
}
