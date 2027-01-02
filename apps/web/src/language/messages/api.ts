import { uiLocale, formatValue } from '../locale.ts';
const pt = { falhaNaAPI: (v0: string | number) => `Falha na API: ${formatValue(v0)}` };
const es: typeof pt = {
  falhaNaAPI: (v0: string | number) => `Error de la API: ${formatValue(v0)}`,
};
export const en: typeof pt = {
  falhaNaAPI: (v0: string | number) => `API error: ${formatValue(v0)}`,
};
export const it: typeof pt = {
  falhaNaAPI: (v0: string | number) => `Errore API: ${formatValue(v0)}`,
};
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
