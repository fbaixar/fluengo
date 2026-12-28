import { plural, uiLocale, formatValue } from '../locale.ts';
const pt = {
  parCertoE: (v0: string | number, v1: string | number) =>
    `Par certo! “${formatValue(v0)}” é “${formatValue(v1)}”.`,
  aindaNaoTenteDeNovo: 'Ainda não. Tente de novo.',
  aindaFaltamPalavras: 'Ainda faltam palavras',
  rodadaMinima: (n: number) =>
    `Para uma rodada de ${n} pares, você precisa de ${n} palavras com traduções diferentes.`,
  faltam: (have: number, need: number) =>
    `Você tem ${have} ${plural(have, 'tradução diferente', 'traduções diferentes')} e precisa de ${need}.`,
  facaUmaLicaoParaAprenderMais: 'Faça uma lição para aprender mais palavras e volte para jogar.',
  sugestaoDeLicao: 'Sugestão de lição:',
  irParaALicao: 'Ir para a lição',
  ligueAsPalavras: 'Ligue as palavras',
  rodada: 'Rodada',
  de: 'de',
  praticaLivre: 'Prática livre',
  paresDaRodada: 'Pares da rodada',
  toqueOuUseOTecladoEscolha:
    'Toque ou use o teclado: escolha uma palavra de cada coluna para ligar os pares.',
  em: 'Em',
  voceCompletouOJogo: 'Você completou o jogo!',
  rodadaCompleta: 'Rodada completa!',
  queTalJogarDeNovoPara: 'Que tal jogar de novo para fixar as palavras?',
  muitoBemVamosParaAProxima: 'Muito bem! Vamos para a próxima rodada.',
  jogarDeNovo: 'Jogar de novo',
  proximaRodada: 'Próxima rodada',
};
const es: typeof pt = {
  parCertoE: (v0: string | number, v1: string | number) =>
    `¡Así es! “${formatValue(v0)}” significa “${formatValue(v1)}”.`,
  aindaNaoTenteDeNovo: 'Todavía no. Inténtalo de nuevo.',
  aindaFaltamPalavras: 'Aún te faltan palabras',
  rodadaMinima: (n: number) =>
    `Para una ronda de ${n} pares, necesitas ${n} palabras con traducciones diferentes.`,
  faltam: (have: number, need: number) =>
    `Tienes ${have} ${plural(have, 'traducción diferente', 'traducciones diferentes')} y necesitas ${need}.`,
  facaUmaLicaoParaAprenderMais: 'Haz una lección para aprender más palabras y vuelve a jugar.',
  sugestaoDeLicao: 'Lección sugerida:',
  irParaALicao: 'Ir a la lección',
  ligueAsPalavras: 'Une las palabras',
  rodada: 'Ronda',
  de: 'de',
  praticaLivre: 'Práctica libre',
  paresDaRodada: 'Pares de la ronda',
  toqueOuUseOTecladoEscolha:
    'Toca o usa el teclado. Elige una palabra de cada columna para formar pares.',
  em: 'En',
  voceCompletouOJogo: '¡Terminaste el juego!',
  rodadaCompleta: '¡Ronda completa!',
  queTalJogarDeNovoPara: '¿Jugamos otra vez para recordar las palabras?',
  muitoBemVamosParaAProxima: '¡Muy bien! Vamos a la siguiente ronda.',
  jogarDeNovo: 'Jugar de nuevo',
  proximaRodada: 'Siguiente ronda',
};
export const copy = () => (uiLocale() === 'es-CO' ? es : pt);
