import type { LearnerLocale } from '@fluengo/contracts';
import { browserLanguages, readStoredLanguage } from './device.ts';
import { decideInitialLanguage } from './language.ts';
let current = readStoredLanguage();
const suggestedLocale = (): LearnerLocale | null => {
  const saved = readStoredLanguage();
  if (saved) return saved;
  return decideInitialLanguage({ saved: null, languages: browserLanguages() }).locale;
};
export const uiLocale = () => current ?? suggestedLocale() ?? 'pt-BR';
// Antes da escolha, o cliente deixa a negociação para o navegador.
export function languageHeaders(): Record<string, string> {
  return current ? { 'Accept-Language': current } : {};
}
export function applyLocale(locale: LearnerLocale | null) {
  current = locale;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale ?? suggestedLocale() ?? 'pt-BR';
  }
}
export function formatValue(value: string | number) {
  return typeof value === 'number' ? new Intl.NumberFormat(uiLocale()).format(value) : value;
}
export const formatDate = (value: Date) => new Intl.DateTimeFormat(uiLocale()).format(value);
// Em português e espanhol, zero também pede o plural ("0 palavras", "0 palabras").
export const plural = (n: number, one: string, other: string) =>
  n === 0 ? other : new Intl.PluralRules(uiLocale()).select(n) === 'one' ? one : other;
