import { plural, uiLocale, formatValue } from '../locale.ts';
const pt = {
  parCertoE: (v0: string | number, v1: string | number) =>
    `Par certo! “${formatValue(v0)}” é “${formatValue(v1)}”.`,
  aindaNaoTenteDeNovo: 'Ainda não. Tente de novo.',
  aindaFaltamPalavras: 'Ainda faltam palavras',
  rodadaMinima: (n: number) =>
    `Para uma rodada de ${formatValue(n)} pares, você precisa de ${formatValue(n)} palavras com traduções diferentes.`,
  faltam: (have: number, need: number) =>
    `Você tem ${formatValue(have)} ${plural(have, 'tradução diferente', 'traduções diferentes')} e precisa de ${formatValue(need)}.`,
  facaUmaLicaoParaAprenderMais: 'Faça uma lição para aprender mais palavras e volte para jogar.',
  sugestaoDeLicao: 'Sugestão de lição:',
  irParaALicao: 'Ir para a lição',
  ligueAsPalavras: 'Ligue as palavras',
  rodada: 'Rodada',
  de: 'de',
  praticaLivre: 'Prática livre',
  paresDaRodada: 'Pares da rodada',
  par: (n: number) => `Par ${formatValue(n)}`,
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
    `Para una ronda de ${formatValue(n)} pares, necesitas ${formatValue(n)} palabras con traducciones diferentes.`,
  faltam: (have: number, need: number) =>
    `Tienes ${formatValue(have)} ${plural(have, 'traducción diferente', 'traducciones diferentes')} y necesitas ${formatValue(need)}.`,
  facaUmaLicaoParaAprenderMais: 'Haz una lección para aprender más palabras y vuelve a jugar.',
  sugestaoDeLicao: 'Lección sugerida:',
  irParaALicao: 'Ir a la lección',
  ligueAsPalavras: 'Une las palabras',
  rodada: 'Ronda',
  de: 'de',
  praticaLivre: 'Práctica libre',
  paresDaRodada: 'Pares de la ronda',
  par: (n: number) => `Pareja ${formatValue(n)}`,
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
export const en: typeof pt = {
  parCertoE: (v0: string | number, v1: string | number) =>
    `Nice match! “${formatValue(v0)}” means “${formatValue(v1)}”.`,
  aindaNaoTenteDeNovo: 'Not yet. Try again.',
  aindaFaltamPalavras: 'Still missing words',
  rodadaMinima: (n: number) =>
    `For a round of ${formatValue(n)} pairs, you need ${formatValue(n)} words with different translations.`,
  faltam: (have: number, need: number) =>
    `You have ${formatValue(have)} ${plural(have, 'different translation', 'different translations')} and you need ${formatValue(need)}.`,
  facaUmaLicaoParaAprenderMais: 'Do a lesson to learn more words, then come back to play.',
  sugestaoDeLicao: 'Suggested lesson:',
  irParaALicao: 'Go to the lesson',
  ligueAsPalavras: 'Match the words',
  rodada: 'Round',
  de: 'of',
  praticaLivre: 'Free practice',
  paresDaRodada: 'Round pairs',
  par: (n: number) => `Pair ${formatValue(n)}`,
  toqueOuUseOTecladoEscolha:
    'Tap or use the keyboard: pick one word from each column to match the pairs.',
  em: 'In',
  voceCompletouOJogo: 'You completed the game!',
  rodadaCompleta: 'Round complete!',
  queTalJogarDeNovoPara: 'How about playing again to lock in the words?',
  muitoBemVamosParaAProxima: "Great job! Let's go to the next round.",
  jogarDeNovo: 'Play again',
  proximaRodada: 'Next round',
};
export const it: typeof pt = {
  parCertoE: (v0: string | number, v1: string | number) =>
    `Ottimo abbinamento! “${formatValue(v0)}” significa “${formatValue(v1)}”.`,
  aindaNaoTenteDeNovo: 'Non ancora. Riprova.',
  aindaFaltamPalavras: 'Mancano ancora delle parole',
  rodadaMinima: (n: number) =>
    `Per un turno di ${formatValue(n)} coppie servono ${formatValue(n)} parole con traduzioni diverse.`,
  faltam: (have: number, need: number) =>
    `Hai ${formatValue(have)} ${plural(have, 'traduzione diversa', 'traduzioni diverse')} e te ne servono ${formatValue(need)}.`,
  facaUmaLicaoParaAprenderMais: 'Fai una lezione per imparare altre parole, poi torna a giocare.',
  sugestaoDeLicao: 'Lezione consigliata:',
  irParaALicao: 'Vai alla lezione',
  ligueAsPalavras: 'Abbina le parole',
  rodada: 'Turno',
  de: 'di',
  praticaLivre: 'Esercizio libero',
  paresDaRodada: 'Coppie del turno',
  par: (n: number) => `Coppia ${formatValue(n)}`,
  toqueOuUseOTecladoEscolha:
    'Tocca o usa la tastiera per scegliere una parola da ogni colonna e formare le coppie.',
  em: 'In',
  voceCompletouOJogo: 'Hai completato il gioco!',
  rodadaCompleta: 'Turno completato!',
  queTalJogarDeNovoPara: 'Vuoi giocare ancora per fissare le parole nella memoria?',
  muitoBemVamosParaAProxima: 'Ottimo lavoro! Passiamo al turno successivo.',
  jogarDeNovo: 'Gioca ancora',
  proximaRodada: 'Turno successivo',
};
export const copy = () =>
  uiLocale() === 'it-IT' ? it : uiLocale() === 'en-US' ? en : uiLocale() === 'es-CO' ? es : pt;
