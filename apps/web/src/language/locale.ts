import type { LearnerLocale } from '@fluengo/contracts';
import { readStoredLanguage } from './device.ts';
let current = readStoredLanguage();
export const uiLocale = () => current ?? 'pt-BR';
// Antes da escolha, o cliente deixa a negociação para o navegador.
export function languageHeaders(): Record<string, string> {
  return current ? { 'Accept-Language': current } : {};
}
export function applyLocale(locale: LearnerLocale | null) {
  current = locale;
  if (typeof document !== 'undefined') document.documentElement.lang = locale ?? 'pt-BR';
}
export function formatValue(value: string | number) {
  return typeof value === 'number' ? new Intl.NumberFormat(uiLocale()).format(value) : value;
}
export const formatDate = (value: Date) => new Intl.DateTimeFormat(uiLocale()).format(value);
// Em português e espanhol, zero também pede o plural ("0 palavras", "0 palabras").
export const plural = (n: number, one: string, other: string) =>
  n === 0 ? other : new Intl.PluralRules(uiLocale()).select(n) === 'one' ? one : other;
