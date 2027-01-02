// Sugere o idioma do site pelo país do visitante. A consulta é local (lista CC0 de faixas de IP):
// o endereço não sai do servidor e o país não é guardado.
import type { LearnerLocale } from '@fluengo/contracts';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isIPv4 } from 'node:net';

const portuguese = ['BR', 'PT', 'AO', 'MZ', 'CV', 'GW', 'ST', 'TL'];
const spanish = [
  ...['AR', 'BO', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'ES', 'GQ', 'GT'],
  ...['HN', 'MX', 'NI', 'PA', 'PE', 'PR', 'PY', 'SV', 'UY', 'VE'],
];
const localeOfCountry = new Map<string, LearnerLocale>([
  ...portuguese.map((code) => [code, 'pt-BR'] as const),
  ...spanish.map((code) => [code, 'es-CO'] as const),
  ['IT', 'it-IT'] as const,
  ...['US', 'GB', 'CA', 'AU', 'NZ', 'IE'].map((code) => [code, 'en-US'] as const),
]);

interface Range {
  start: number;
  end: number;
  locale: LearnerLocale;
}

/** Lê `inicio,fim,PAÍS` (endereços como números, em ordem crescente) e guarda só o que interessa. */
export function parseRanges(csv: string): Range[] {
  const ranges: Range[] = [];
  for (const line of csv.split('\n')) {
    const [start, end, country = ''] = line.split(',');
    const locale = localeOfCountry.get(country.trim());
    if (locale) ranges.push({ start: Number(start), end: Number(end), locale });
  }
  return ranges;
}

export function localeInRanges(ranges: readonly Range[], ip: string): LearnerLocale | null {
  const address = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  // O site só tem endereço IPv4.
  if (!isIPv4(address)) return null;
  const value = address.split('.').reduce((total, part) => total * 256 + Number(part), 0);
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const range = ranges[middle]!;
    if (value < range.start) high = middle - 1;
    else if (value > range.end) low = middle + 1;
    else {
      if (range.locale === 'it-IT' && process.env.FLUENGO_ITALIAN_UI !== '1') return null;
      return range.locale === 'en-US' && process.env.FLUENGO_ENGLISH !== '1' ? null : range.locale;
    }
  }
  return null;
}

let loaded: Range[] | undefined;

export function localeForIp(ip: string): LearnerLocale | null {
  loaded ??= parseRanges(
    readFileSync(
      createRequire(import.meta.url).resolve(
        '@ip-location-db/geo-whois-asn-country/geo-whois-asn-country-ipv4-num.csv',
      ),
      'utf8',
    ),
  );
  return localeInRanges(loaded, ip);
}
