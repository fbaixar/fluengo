// Regras puras de idioma de quem fala. Guardar e navegar fica com a integração.
import type { Course, LearnerLocale } from '@fluengo/contracts';
import { italianUiEnabled, englishEnabled, isLearnerLocale } from './device.ts';

export interface InitialLanguageInput {
  /** Escolha já salva, se houver. */
  saved?: string | null;
  /** Idiomas preferidos do aparelho, na ordem (normalmente `navigator.languages`). */
  languages?: readonly string[] | null;
}

export type InitialLanguage =
  | { source: 'saved'; locale: LearnerLocale }
  | { source: 'browser'; locale: LearnerLocale }
  | { source: 'ask'; locale: null };

const localeOf = (value: unknown): LearnerLocale | null => (isLearnerLocale(value) ? value : null);

/** `pt*` é para quem fala português; `es*`, para quem fala espanhol. */
export function localeForLanguageTag(tag: string): LearnerLocale | null {
  const normalized = tag.trim().toLowerCase();
  if (/^pt(?:[-_]|$)/.test(normalized)) return 'pt-BR';
  if (/^es(?:[-_]|$)/.test(normalized)) return 'es-CO';
  if (/^it(?:[-_]|$)/.test(normalized) && italianUiEnabled()) return 'it-IT';
  if (/^en(?:[-_]|$)/.test(normalized) && englishEnabled()) return 'en-US';
  return null;
}

/**
 * Escolha salva vale como escolha; sem ela, o aparelho só sugere. Sugerir não é escolher:
 * a tela de escolha ainda precisa aparecer com a sugestão pré-destacada.
 */
export function decideInitialLanguage({
  saved,
  languages,
}: InitialLanguageInput = {}): InitialLanguage {
  const chosen = localeOf(saved);
  if (chosen) return { source: 'saved', locale: chosen };
  for (const language of languages ?? []) {
    const found = localeForLanguageTag(language);
    if (found) return { source: 'browser', locale: found };
  }
  return { source: 'ask', locale: null };
}

/** O curso é do público quando o `from` dele é o idioma de quem está usando o site. */
export function isCourseForAudience(
  course: Pick<Course, 'from'> | LearnerLocale,
  audience: LearnerLocale | null | undefined,
): boolean {
  if (!audience) return false;
  const from = typeof course === 'string' ? course : course.from;
  return from === audience;
}
