// Nome do filhote: guardamos só a parte escolhida; "-Flui" é acrescentado na exibição.
import { fluiNameSchema } from '@fluengo/contracts';
import { learningConfig } from './config.ts';
import { stripAccents } from './text.ts';

export type NameProblem = 'length' | 'characters' | 'offensive';
export type NameResult =
  { ok: true; name: string } | { ok: false; reason: NameProblem; message: string };

const messages: Record<NameProblem, string> = {
  length: 'Escolha um nome de 2 a 12 letras.',
  characters: 'Use só letras, com um espaço ou hífen entre elas.',
  offensive: 'Que tal outro nome para o seu filhote?',
};

// Lista curta e local. Compara palavras inteiras, nunca trechos ("Cunha" e "Dickson" passam).
const offensive = new Set(
  // português
  (
    'puta puto merda bosta caralho porra foda fodase buceta boceta cu cuzao viado arrombado fdp ' +
    // inglês
    'fuck fucker shit bitch asshole cunt nigger nigga whore slut faggot ' +
    // espanhol
    'mierda pendejo cabron verga joder marica gonorrea hijueputa malparido culero'
  ).split(' '),
);

const refuse = (reason: NameProblem): NameResult => ({
  ok: false,
  reason,
  message: messages[reason],
});

export function parseFluiName(input: string): NameResult {
  // Invisíveis antes de normalizar espaços: alguns contam como espaço para o JavaScript.
  if (/\p{Default_Ignorable_Code_Point}|\p{Cf}/u.test(input)) return refuse('characters');
  const clean = input
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .replace(/\p{Pd}/gu, '-')
    .trim()
    .replace(/(?:[ -]+flui)+$/i, '');
  if (/^-+flui$/i.test(clean)) return refuse('length');
  const length = [...clean].length;
  const { min, max } = learningConfig.name;
  if (length === 0) return refuse('length');
  if (!/^\p{Script=Latin}+(?:[ -]\p{Script=Latin}+)*$/u.test(clean)) return refuse('characters');
  if (length < min || length > max) return refuse('length');
  const words = stripAccents(clean.toLowerCase()).split(/[ -]/);
  if ([...words, words.join('')].some((word) => offensive.has(word))) return refuse('offensive');
  const [first = '', ...rest] = clean;
  return { ok: true, name: fluiNameSchema.parse(first.toLocaleUpperCase('pt-BR') + rest.join('')) };
}

/** Única função que monta o nome exibido. */
export function fluiDisplayName(name: string | null | undefined): string {
  return `${name ?? learningConfig.name.fallback}-Flui`;
}

/** Sugestão a partir do nome da conta. A pessoa precisa confirmar: nada é preenchido sozinho. */
export function suggestFluiName(accountName: string): string | null {
  const [first = ''] = accountName.trim().split(/\s+/);
  const result = parseFluiName(first);
  return result.ok ? result.name : null;
}
