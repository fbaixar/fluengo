/** Ordem por unidade de código: igual em qualquer aparelho, ao contrário de `localeCompare`. */
export const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
