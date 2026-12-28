// Em que fuso contar o dia. Quem conta é `localDay`; aqui só se escolhe o fuso.
import { localDay } from '@fluengo/learning';

export const defaultTimeZone = 'America/Sao_Paulo';

/** Nome IANA canônico, ou `undefined`. Deslocamentos fixos (`+03:00`) não são aceitos. */
export function parseTimeZone(value: string): string | undefined {
  if (/^[+-]/.test(value)) return undefined;
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

export interface StudiedDay {
  at: number;
  day: string;
  timeZone: string;
}

/**
 * Trocar de fuso não cria dia extra: um instante que ainda cai num dia já estudado, no fuso em
 * que esse dia foi contado, continua nele. E depois do último estudo o dia não volta atrás.
 */
export function zoneFor(occurredAt: string, current: string, studied: readonly StudiedDay[]) {
  const at = Date.parse(occurredAt);
  let same: StudiedDay | undefined;
  let previous: StudiedDay | undefined;
  // O instante é um só: o dia dele se calcula uma vez por fuso, não uma vez por estudo.
  const days = new Map<string, string>();
  const dayIn = (timeZone: string) => {
    let day = days.get(timeZone);
    if (!day) days.set(timeZone, (day = localDay(occurredAt, timeZone)));
    return day;
  };
  for (const entry of studied) {
    const closer = !same || Math.abs(entry.at - at) < Math.abs(same.at - at);
    if (closer && dayIn(entry.timeZone) === entry.day) same = entry;
    if (entry.at <= at && (!previous || entry.day > previous.day)) previous = entry;
  }
  if (same) return same.timeZone;
  if (previous && dayIn(current) < previous.day) return previous.timeZone;
  return current;
}
