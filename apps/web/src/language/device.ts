import type { LearnerLocale } from '@fluengo/contracts';

/** Escolha de idioma guardada no aparelho. */
export const languageStorageKey = 'fluengo.language';

/** Guardado no aparelho só enquanto o servidor disser que o inglês está ligado. */
export const englishStorageKey = 'fluengo.english';
/** Guardado no aparelho só enquanto o servidor disser que o italiano está ligado. */
export const italianStorageKey = 'fluengo.italian';
export const italianUiStorageKey = 'fluengo.italianUi';

export function englishEnabled(): boolean {
  try {
    return deviceStorage()?.getItem(englishStorageKey) === '1';
  } catch {
    return false;
  }
}

export function italianEnabled(): boolean {
  try {
    return deviceStorage()?.getItem(italianStorageKey) === '1';
  } catch {
    return false;
  }
}
export function italianUiEnabled(): boolean {
  try {
    return deviceStorage()?.getItem(italianUiStorageKey) === '1';
  } catch {
    return false;
  }
}

function writeEnglish(on: boolean): void {
  try {
    if (on) deviceStorage()?.setItem(englishStorageKey, '1');
    else deviceStorage()?.removeItem(englishStorageKey);
  } catch {
    // Sem armazenamento, o inglês fica escondido.
  }
}

function writeItalian(on: boolean): void {
  try {
    if (on) deviceStorage()?.setItem(italianStorageKey, '1');
    else deviceStorage()?.removeItem(italianStorageKey);
  } catch {
    // Sem armazenamento, o italiano fica escondido.
  }
}
function writeItalianUi(on: boolean): void {
  try {
    if (on) deviceStorage()?.setItem(italianUiStorageKey, '1');
    else deviceStorage()?.removeItem(italianUiStorageKey);
  } catch {
    // Sem armazenamento, o italiano fica escondido.
  }
}

export function isLearnerLocale(value: unknown): value is LearnerLocale {
  return (
    (value === 'it-IT' && italianUiEnabled()) ||
    value === 'pt-BR' ||
    value === 'es-CO' ||
    (value === 'en-US' && englishEnabled())
  );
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

/** Sugestão do servidor pelo país do visitante; sem resposta, segue a escolha na tela. */
export async function detectLanguage(): Promise<LearnerLocale | null> {
  try {
    const response = await fetch('/api/locale');
    const body = (await response.json()) as {
      locale?: unknown;
      italianUiEnabled?: unknown;
      englishEnabled?: unknown;
      italianEnabled?: unknown;
    };
    writeItalianUi(body.italianUiEnabled === true);
    writeEnglish(body.englishEnabled === true);
    writeItalian(body.italianEnabled === true);
    return isLearnerLocale(body.locale) ? body.locale : null;
  } catch {
    return null;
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
