// Países para o select: nomes do Intl.DisplayNames no idioma da tela, Brasil e Colômbia primeiro.
import { countries } from 'country-flag-icons';
import { uiLocale } from '../language/locale.ts';

export interface CountryOption {
  code: string;
  name: string;
}

const first = ['BR', 'CO'];
const cache = new Map<string, CountryOption[]>();

function names(locale: string) {
  try {
    return new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' });
  } catch {
    return undefined;
  }
}

export function countryName(code: string, locale: string = uiLocale()): string {
  try {
    return names(locale)?.of(code) ?? code;
  } catch {
    return code;
  }
}

export function countryOptions(locale: string = uiLocale()): CountryOption[] {
  const cached = cache.get(locale);
  if (cached) return cached;
  const display = names(locale);
  const options: CountryOption[] = [];
  const seen = new Set<string>();
  for (const code of countries) {
    if (!/^[A-Z]{2}$/.test(code) || seen.has(code)) continue;
    let name: string | undefined;
    try {
      name = display?.of(code);
    } catch {
      continue;
    }
    if (!name) continue;
    seen.add(code);
    options.push({ code, name });
  }
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const ahead = first
    .map((code) => options.find((option) => option.code === code))
    .filter((option): option is CountryOption => option !== undefined);
  const rest = options.filter((option) => !first.includes(option.code));
  rest.sort((a, b) => collator.compare(a.name, b.name));
  cache.set(locale, [...ahead, ...rest]);
  return cache.get(locale)!;
}
