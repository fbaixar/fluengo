import type { LearnerLocale } from '@fluengo/contracts';

/** Escolha de idioma guardada no aparelho. */
export const languageStorageKey = 'fluengo.language';

export function isLearnerLocale(value: unknown): value is LearnerLocale {
  return value === 'pt-BR' || value === 'es-CO';
}

function deviceStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function readStoredLanguage(): LearnerLocale | null {
  try {
    const raw = deviceStorage()?.getItem(languageStorageKey) ?? null;
    return isLearnerLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

export const languageChangeEvent = 'fluengo-language-change';

export function writeStoredLanguage(locale: LearnerLocale): void {
  try {
    deviceStorage()?.setItem(languageStorageKey, locale);
  } catch {
    // Sem armazenamento, a escolha vale na memória enquanto a página estiver aberta.
  }
  try {
    window.dispatchEvent(new CustomEvent(languageChangeEvent, { detail: locale }));
  } catch {
    // Sem janela (teste isolado do armazenamento), só o valor guardado importa.
  }
}

export function browserLanguages(): readonly string[] {
  try {
    if (navigator.languages?.length) return navigator.languages;
    return navigator.language ? [navigator.language] : [];
  } catch {
    return [];
  }
}
