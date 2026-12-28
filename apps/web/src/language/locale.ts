import type { LearnerLocale } from '@fluengo/contracts';
import { readStoredLanguage } from './device.ts';
let current = readStoredLanguage();
export const uiLocale = () => current ?? 'pt-BR';
// Antes da escolha, o cliente deixa a negociação para o navegador.
export function languageHeaders(): Record<string, string> {
  return current ? { 'Accept-Language': current } : {};
}
export function applyLocale(locale: LearnerLocale) {
  current = locale;
  document.documentElement.lang = locale;
}
export function formatValue(value: string | number) {
  return typeof value === 'number' ? new Intl.NumberFormat(uiLocale()).format(value) : value;
}
export const formatDate = (value: Date) => new Intl.DateTimeFormat(uiLocale()).format(value);
export const plural = (n: number, one: string, other: string) =>
  new Intl.PluralRules(uiLocale()).select(n) === 'one' ? one : other;
