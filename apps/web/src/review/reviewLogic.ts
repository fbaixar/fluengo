import { copy } from '../language/messages/review.ts';
// Regras puras da tela de revisão: fila do dia, pista e proteção contra toque duplo.
import type { ReviewItem } from '@fluengo/contracts';
import { gradeText, learningConfig, type Grade } from '@fluengo/learning';

export const REVIEW_PER_DAY = learningConfig.review.perDay;
export const REVIEW_ATTEMPTS = learningConfig.lesson.attempts;
export const TAP_GUARD_MS = 350;
export const TAP_GUARD_DISTANCE = 28;

export type ReviewGrade = Grade;

export function limitQueue(items: readonly ReviewItem[]): ReviewItem[] {
  return items.slice(0, REVIEW_PER_DAY);
}

export function gradeReview(text: string, item: Pick<ReviewItem, 'target'>): ReviewGrade {
  return gradeText(text, [item.target]).result;
}

/** Pista curta que não entrega a resposta inteira. */
export function hintFor(target: string, locale = 'pt-BR'): string {
  const trimmed = target.trim();
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const letters = [...trimmed].filter((char) => /[\p{L}\p{N}]/u.test(char)).length;
  const first = [...trimmed][0]?.toLocaleLowerCase(locale) ?? '';
  const count = letters === 1 ? '1 letra' : `${letters} letras`;
  const parts = words > 1 ? copy().palavrasE(words, count) : count;
  return copy().comecaComETem(first, parts);
}

export interface TapPoint {
  time: number;
  x: number;
  y: number;
}

/**
 * Ignora um segundo toque rápido no mesmo lugar. `detail === 0` é teclado e nunca é barrado.
 */
export function isGuardedTap(
  last: TapPoint | null,
  event: { detail: number; clientX: number; clientY: number },
  now: number,
): boolean {
  if (!last || event.detail === 0) return false;
  if (now - last.time >= TAP_GUARD_MS) return false;
  return Math.hypot(event.clientX - last.x, event.clientY - last.y) < TAP_GUARD_DISTANCE;
}

/** UUID v4 para o eventId idempotente do reviewAnswer. */
export function defaultEventId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index++) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
