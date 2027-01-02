// Regras da comunidade: semana do ranking, pódio, XP de quem ajuda e o que uma dúvida pode dizer.
import type {
  BadgeKind,
  CommunityLanguage,
  CourseId,
  LearnerLocale,
  LedgerEntry,
} from '@fluengo/contracts';
import { addDays, weekStart } from './calendar.ts';
import { learningConfig } from './config.ts';
import { isOffensive } from './name.ts';
import { totals } from './progress.ts';

const languages: Record<CourseId, CommunityLanguage> = {
  en: 'en',
  'en-es': 'en',
  'es-CO': 'es',
  'pt-BR': 'pt',
  'es-en': 'es',
  'pt-en': 'pt',
  'en-it': 'en',
  'es-it': 'es',
  'pt-it': 'pt',
  it: 'it',
  'it-es': 'it',
  'it-en': 'it',
};
export const languageOf = (course: CourseId) => languages[course];
export const coursesOf = (language: CommunityLanguage) =>
  (Object.keys(languages) as CourseId[]).filter((course) => languages[course] === language);

/** Brasília, sem horário de verão: a semana vira para todo mundo no mesmo instante. */
const offsetHours = 3;
const hour = 60 * 60 * 1000;

/** Semana ISO: a que contém a quinta-feira manda no ano. */
export function weekNumber(week: string): number {
  const thursday = addDays(week, 3);
  const first = Date.parse(`${thursday.slice(0, 4)}-01-01T00:00:00Z`);
  return Math.floor((Date.parse(`${thursday}T00:00:00Z`) - first) / (7 * 24 * hour)) + 1;
}

/** Uma semana a partir da segunda-feira dela. `endsAt` já é da semana seguinte. */
export function weekOf(week: string) {
  const at = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + offsetHours * hour);
  return {
    week,
    weekNumber: weekNumber(week),
    startsAt: at(week),
    endsAt: at(addDays(week, 7)),
  };
}
export const communityWeek = (now: Date) =>
  weekOf(weekStart(new Date(now.getTime() - offsetHours * hour).toISOString().slice(0, 10)));

/** XP de um dia (de Brasília) que conta no ranking. O XP da própria pessoa não tem esse teto. */
export const rankedXp = (daily: readonly number[]) =>
  daily.reduce((sum, xp) => sum + Math.min(xp, learningConfig.community.rankedXpPerDay), 0);

export interface Standing {
  userId: string;
  score: number;
  /** Quando chegou a esse total, em milissegundos: no empate, vale quem chegou antes. */
  reachedAt: number;
}
/** Do primeiro ao último, sem quem não pontuou. A ordem nunca depende da ordem de entrada. */
export const standings = <T extends Standing>(rows: readonly T[]): T[] =>
  rows
    .filter((row) => row.score > 0)
    .sort(
      (a, b) => b.score - a.score || a.reachedAt - b.reachedAt || (a.userId < b.userId ? -1 : 1),
    );

export const podium: readonly BadgeKind[] = ['gold', 'silver', 'bronze'];

/** Quanto vale a próxima ajuda de quem já ajudou `helped` vezes. */
export const helpXp = (helped: number): number =>
  learningConfig.community.help.steps.findLast((step) => helped >= step.from)!.xp;

type Help = Extract<LedgerEntry, { kind: 'help' }>;
/**
 * Lança uma ajuda marcada por quem perguntou. O `eventId` sai do id da resposta: marcar de novo não
 * soma. Passou do limite do dia ou da mesma dupla na semana, a ajuda conta, mas sem XP.
 * Ajudar não é dia de estudo: não mexe em marcos nem na meta semanal.
 */
export function recordHelp(
  ledger: readonly LedgerEntry[],
  event: { eventId: string; occurredAt: string; course: CourseId; samePersonThisWeek: number },
): { entry: Help; duplicate: boolean } {
  const { eventId, occurredAt, course, samePersonThisWeek } = event;
  const helps = ledger.filter((entry): entry is Help => entry.kind === 'help');
  const existing = helps.find((entry) => entry.eventId === eventId);
  if (existing) return { entry: existing, duplicate: true };
  const { perDay, perPersonWeek } = learningConfig.community.help;
  const day = new Date(Date.parse(occurredAt) - offsetHours * hour).toISOString().slice(0, 10);
  const today = helps.filter((entry) => entry.day === day && entry.xp > 0).length;
  const paid = today < perDay && samePersonThisWeek < perPersonWeek;
  const xp = paid ? helpXp(helps.length) : 0;
  const before = totals(ledger).xp;
  const { xpPerSeed } = learningConfig.seeds;
  const seeds = Math.floor((before + xp) / xpPerSeed) - Math.floor(before / xpPerSeed);
  return { entry: { kind: 'help', eventId, occurredAt, day, course, xp, seeds }, duplicate: false };
}

export type PostProblem = 'contact' | 'offensive';
const postMessages: Record<PostProblem, readonly [pt: string, es: string]> = {
  contact: [
    'Para a segurança de todos, não escreva links, telefones, e-mails nem perfis de redes.',
    'Por la seguridad de todos, no escribas enlaces, teléfonos, correos ni perfiles de redes.',
  ],
  offensive: [
    'Vamos manter a conversa gentil. Tente dizer de outro jeito.',
    'Mantengamos la conversación amable. Intenta decirlo de otra forma.',
  ],
};
export const postMessage = (problem: PostProblem) => postMessages[problem];

/**
 * Links, e-mails, @perfis e telefones: a comunidade não troca contato. É a primeira barreira, para
 * os formatos comuns; o que for disfarçado de propósito fica para a denúncia e a revisão.
 */
const contacts = [
  /(?:https?:|www\.)/i,
  /[\p{L}\p{N}_-]\.(?:com|net|org|info|biz|edu|gov|br|co|mx|uk|io|tv|app|dev|gg|ly|link|site|online|store|shop|club|blog|chat|live|web|xyz)(?![\p{L}\p{N}])/iu,
  /[\p{L}\p{N}_-]\.\p{L}{2,}\//u,
  /\S@\S/,
  /(?:^|[^\p{L}\p{N}])@\s?[\p{L}\p{N}_]/u,
  // Oito algarismos ou mais com qualquer sinal no meio, menos os de data, hora e lista.
  /\d(?:[^\p{L}\d/:,;]*\d){7,}/u,
];
const dates =
  /(?<![\d+][-. ]?)(?:[12]\d{3}([-.])(?:0?[1-9]|1[0-2])\1(?:0?[1-9]|[12]\d|3[01])|(?:(?:0?[1-9]|[12]\d|3[01])([-.])(?:0?[1-9]|1[0-2])\2|(?:0?[1-9]|1[0-2])([-.])(?:0?[1-9]|[12]\d|3[01])\3)[12]\d{3})(?![-.]?\d)/g;
export function postProblem(input: string): PostProblem | null {
  const typed = input.normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}|\p{Cf}/gu, '');
  // Data não é telefone: "2026-12-29" e "29.12.2026" também têm oito algarismos.
  const undated = typed.replace(dates, ' data ');
  if (contacts.some((pattern) => pattern.test(undated))) return 'contact';
  return isOffensive(typed) ? 'offensive' : null;
}

/** Título de um selo, sem a semana. */
export const badgeTitles: Record<BadgeKind, Record<LearnerLocale, string>> = {
  gold: {
    'pt-BR': 'Ouro da semana',
    'es-CO': 'Oro de la semana',
    'it-IT': 'Oro della settimana',
    'en-US': 'Gold of the week',
  },
  silver: {
    'pt-BR': 'Prata da semana',
    'es-CO': 'Plata de la semana',
    'it-IT': 'Argento della settimana',
    'en-US': 'Silver of the week',
  },
  bronze: {
    'pt-BR': 'Bronze da semana',
    'es-CO': 'Bronce de la semana',
    'it-IT': 'Bronzo della settimana',
    'en-US': 'Bronze of the week',
  },
  teacher: {
    'pt-BR': 'Melhor professor',
    'es-CO': 'Mejor profe',
    'it-IT': 'Miglior insegnante',
    'en-US': 'Best teacher',
  },
  helper: {
    'pt-BR': 'Mais ativo na ajuda',
    'es-CO': 'Quien más participa',
    'it-IT': 'Sempre pronto ad aiutare',
    'en-US': 'Top helper',
  },
  'full-week': {
    'pt-BR': 'Semana completa',
    'es-CO': 'Semana completa',
    'it-IT': 'Settimana completa',
    'en-US': 'Full week',
  },
};

/** Títulos dos selos em inglês (en-US). */
export const badgeTitlesEn: Record<BadgeKind, string> = {
  gold: 'Gold of the week',
  silver: 'Silver of the week',
  bronze: 'Bronze of the week',
  teacher: 'Best teacher',
  helper: 'Top helper',
  'full-week': 'Full week',
};
