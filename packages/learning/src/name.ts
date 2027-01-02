// Nome do filhote: guardamos só a parte escolhida; "-Flui" é acrescentado na exibição.
import { type LearnerLocale, fluiNameSchema } from '@fluengo/contracts';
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

const spanish: Record<NameProblem, string> = {
  length: 'Elige un nombre de 2 a 12 letras.',
  characters: 'Usa solo letras. Entre ellas puede ir un espacio o un guion.',
  offensive: '¿Qué tal otro nombre para tu polluelo?',
  suffix: 'Escribe un nombre antes de "-Flui".',
};

const nameMessagesIt: Record<NameProblem, string> = {
  length: 'Scegli un nome da 2 a 12 lettere.',
  characters: 'Usa solo lettere, separate da uno spazio o da un trattino.',
  offensive: 'Che ne dici di un altro nome per il tuo Flui?',
  suffix: 'Scrivi un nome prima di “-Flui”.',
};
export const nameMessagesEn: Record<NameProblem, string> = {
  length: 'Choose a name with 2 to 12 letters.',
  characters: 'Use only letters, with a space or hyphen between them.',
  offensive: 'How about another name for your pet?',
  suffix: 'Type a name before "-Flui".',
};

/** Prefixo do nome exibido quando a pessoa ainda não escolheu um, em inglês. */
export const fluiNameFallbackEn = 'My';

export function nameMessage(reason: NameProblem, locale: LearnerLocale) {
  return (
    locale === 'en-US'
      ? nameMessagesEn
      : locale === 'it-IT'
        ? nameMessagesIt
        : locale === 'es-CO'
          ? spanish
          : messages
  )[reason];
}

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
    'mierdas pendejos pendejas cabrones cabronas maricas maricones gonorreas hijueputas',
    'hijoputa hijaputa hijodeputa hijadeputa malparidos malparidas culeros culeras',
    'hijoputas hijaputas hijosdeputa hijasdeputa',
    'malparido malparida culero culera coño coños chingar vergas culo culos',
    'guevon guevona guevones guevonas huevon huevona huevones huevonas',
    'pirobo piroba pirobos pirobas mamaguevo mamaguevos mamahuevo mamahuevos',
    'carechimba carechimbas',
  ]
    .join(' ')
    .split(' '),
);
/** Num texto corrido, "rola" é verbo de todo dia: só no nome do filhote ela é recusada. */
export const isOffensive = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFC')
    .split(/[^\p{L}]+/u)
    .flatMap((word) => [word.split('ñ').map(stripAccents).join('ñ'), stripAccents(word)])
    .some((word) => word !== 'rola' && offensive.has(word));

export function parseFluiName(input: string, locale: LearnerLocale = 'pt-BR'): NameResult {
  const refuse = (reason: NameProblem): NameResult => ({
    ok: false,
    reason,
    message: nameMessage(reason, locale),
  });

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
  // Preserve o ñ mesmo com vogais acentuadas: "cóño" é impróprio, "cono" é comida.
  const withEnye = lower.split('ñ').map(stripAccents).join('ñ');
  const words = [withEnye, stripAccents(lower)].flatMap((text) => {
    const parts = text.split(/[ -]/);
    return [...parts, parts.join('')];
  });
  if (words.some((word) => offensive.has(word))) return refuse('offensive');
  return { ok: true, name: fluiNameSchema.parse(name) };
}
/** Única função que monta o nome exibido. */
export function fluiDisplayName(
  name: string | null | undefined,
  locale: LearnerLocale = 'pt-BR',
): string {
  return `${name ?? (locale === 'en-US' ? fluiNameFallbackEn : locale === 'it-IT' ? 'Mio' : locale === 'es-CO' ? 'Mi' : learningConfig.name.fallback)}-Flui`;
}

/** Sugestão a partir do nome da conta. A pessoa precisa confirmar: nada é preenchido sozinho. */
export function suggestFluiName(accountName: string): string | null {
  const [first = ''] = accountName.trim().split(/\s+/);
  const result = parseFluiName(first);
  return result.ok ? result.name : null;
}
