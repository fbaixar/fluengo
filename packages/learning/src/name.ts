// Nome do filhote: guardamos só a parte escolhida; "-Flui" é acrescentado na exibição.
import { fluiNameSchema } from '@fluengo/contracts';
import { learningConfig } from './config.ts';
import { stripAccents } from './text.ts';

export type NameProblem = 'length' | 'characters' | 'offensive' | 'suffix';
export type NameResult =
  { ok: true; name: string } | { ok: false; reason: NameProblem; message: string };

const messages: Record<NameProblem, string> = {
  length: 'Escolha um nome de 2 a 12 letras.',
  characters: 'Use só letras, com um espaço ou hífen entre elas.',
  offensive: 'Que tal outro nome para o seu filhote?',
  suffix: 'Escreva um nome antes do "-Flui".',
};

// Lista curta e local. Compara palavras inteiras, nunca trechos ("Cunha" e "Dickson" passam).
const offensive = new Set(
  [
    // português
    'puta putas puto putos putaria merda merdas bosta caralho porra foda fodas foder fodase fodido',
    'buceta boceta xoxota piroca rola cu cuzao viado viadinho arrombado arrombada fdp vsf vtnc',
    'filhodaputa vadia vagabunda punheta',
    // inglês
    'fuck fucks fucker fucking motherfucker shit bitch bitches asshole cunt pussy nigger nigga',
    'whore slut faggot nazi hitler',
    // espanhol
    'mierda pendejo pendeja cabron cabrona verga joder marica maricon gonorrea hijueputa hpta',
    'malparido malparida culero coño chingar',
  ]
    .join(' ')
    .split(' '),
);
const refuse = (reason: NameProblem): NameResult => ({
  ok: false,
  reason,
  message: messages[reason],
});

export function parseFluiName(input: string): NameResult {
  // Invisíveis antes de normalizar espaços: alguns contam como espaço para o JavaScript.
  if (/\p{Default_Ignorable_Code_Point}|\p{Cf}/u.test(input)) return refuse('characters');
  const typed = input
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .replace(/\p{Pd}/gu, '-')
    .trim();
  // Só o sufixo ("Flui", "-Flui", "flui flui") não é um nome.
  if (/^[ -]*flui(?:[ -]+flui)*$/i.test(typed)) return refuse('suffix');
  const clean = typed.replace(/(?:[ -]+flui)+$/i, '');
  if (clean === '') return refuse('length');
  // A maiúscula entra antes da validação: ela pode mudar o tamanho ("ß") ou decompor a letra.
  const [initial = '', ...rest] = clean;
  const name = (initial.toLocaleUpperCase('pt-BR') + rest.join('')).normalize('NFC');
  if (!/^\p{Script=Latin}+(?:[ -]\p{Script=Latin}+)*$/u.test(name)) return refuse('characters');
  const length = [...name].length;
  const { min, max } = learningConfig.name;
  if (length < min || length > max) return refuse('length');
  const lower = name.toLowerCase();
  // Com e sem acento: "coño" e "Cabrón" precisam bater, sempre por palavra inteira.
  const words = [lower, stripAccents(lower)].flatMap((text) => {
    const parts = text.split(/[ -]/);
    return [...parts, parts.join('')];
  });
  if (words.some((word) => offensive.has(word))) return refuse('offensive');
  return { ok: true, name: fluiNameSchema.parse(name) };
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
