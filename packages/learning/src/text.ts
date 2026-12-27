export function normalize(value: string): string {
  return (
    value
      .normalize('NFC')
      .toLowerCase()
      // Apóstrofo some ("I'm" = "Im"); o resto da pontuação separa palavras.
      .replace(/['’‘`´]/g, '')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .trim()
  );
}

export const stripAccents = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '');
