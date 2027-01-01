// Palavras da língua estudada que um aluno pode trocar sem errar: não entram na mesma rodada.
// A chave é a palavra-alvo, então a lista serve a qualquer língua de apoio (pt-BR, es...).
// O vocabulário não diz quais são sinônimos; acrescente um grupo ao criar lições com novos pares.

export const SYNONYM_GROUPS: Record<'en' | 'es' | 'pt' | 'it', readonly (readonly string[])[]> = {
  en: [
    ['hi', 'hello'],
    // Dois pares, e não um trio: "see you" (até mais) não troca com "bye" (tchau).
    ['bye', 'goodbye'],
    ['goodbye', 'see you'],
    ['thanks', 'thank you'],
    ['big', 'large'],
    ['sorry', 'excuse me'],
    ["I'd like", 'wanted'],
  ],
  // Pares usted/tú ficam de fora: a carta mostra "o senhor ou a senhora" ou "você".
  es: [
    ['Hasta luego', 'nos vemos'],
    ['¿Cómo estás?', '¿cómo vas?'],
    ['¿Y tú?', '¿y vos?'],
    ['libra', 'medio kilo'],
    ['falta', 'me falta'],
    ['Hola', '¿Qué más?'],
  ],
  pt: [],
  it: [],
};
