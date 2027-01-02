import { copy } from '../language/messages/language.ts';
// Dados de idioma que vêm do curso. O id é só o último recurso quando um componente
// isolado ainda não recebeu o objeto do curso.
import { courseIdSchema, type Course, type CourseId, type LearnerLocale } from '@fluengo/contracts';

type CourseLanguageData = Pick<Course, 'from' | 'locale'>;
export type CourseLike = CourseId | CourseLanguageData;

const fallback: Record<CourseId, CourseLanguageData> = {
  en: { from: 'pt-BR', locale: 'en-US' },
  'es-CO': { from: 'pt-BR', locale: 'es-CO' },
  'en-es': { from: 'es-CO', locale: 'en-US' },
  'pt-BR': { from: 'es-CO', locale: 'pt-BR' },
  'es-en': { from: 'en-US', locale: 'es-CO' },
  'pt-en': { from: 'en-US', locale: 'pt-BR' },
  it: { from: 'pt-BR', locale: 'it-IT' },
  'it-es': { from: 'es-CO', locale: 'it-IT' },
  'en-it': { from: 'it-IT', locale: 'en-US' },
  'es-it': { from: 'it-IT', locale: 'es-CO' },
  'pt-it': { from: 'it-IT', locale: 'pt-BR' },
  'it-en': { from: 'en-US', locale: 'it-IT' },
};

export function courseMeta(course: CourseLike): CourseLanguageData {
  return typeof course === 'string' ? fallback[course] : course;
}

/** Idioma de quem fala o curso: é o idioma da interface e das traduções (`pt`, `examplePt`). */
export function courseAudience(course: CourseLike): LearnerLocale {
  return courseMeta(course).from;
}

/** Idioma-alvo e voz do curso. */
export function courseTargetLocale(course: CourseLike): Course['locale'] {
  return courseMeta(course).locale;
}

const targetHtmlLangs: Record<Course['locale'], string> = {
  'en-US': 'en',
  'es-CO': 'es-CO',
  'pt-BR': 'pt-BR',
  'it-IT': 'it-IT',
};

/** Tag de lang para os textos no idioma-alvo. */
export function targetHtmlLang(course: CourseLike): string {
  return targetHtmlLangs[courseTargetLocale(course)];
}

/** Tag de lang para as traduções e explicações, no idioma de quem fala. */
export function audienceHtmlLang(course: CourseLike): LearnerLocale {
  return courseAudience(course);
}

const targetNames: Record<Course['locale'], string> = {
  get 'en-US'() {
    return copy().ingles;
  },
  get 'es-CO'() {
    return copy().espanholIdioma;
  },
  get 'pt-BR'() {
    return copy().portugues;
  },
  get 'it-IT'() {
    return copy().italiano;
  },
};

export function targetLanguageName(course: CourseLike): string {
  return targetNames[courseTargetLocale(course)];
}

export function audienceLanguageName(course: CourseLike): string {
  const audience = courseAudience(course);
  if (audience === 'it-IT') return copy().italiano;
  if (audience === 'en-US') return copy().ingles;
  return audience === 'pt-BR' ? copy().portugues : copy().espanholIdioma;
}

/** Ordem de vozes do aparelho para o idioma-alvo do curso. */
export function voiceLocales(course: CourseLike): readonly string[] {
  const locale = courseTargetLocale(course);
  return locale === 'es-CO' ? ['es-CO', 'es-MX', 'es-US', 'es-419'] : [locale];
}

/** Curso a que pertence um identificador prefixado (unidade, lição ou história). */
export function courseIdFromPrefix(identifier: string): CourseId | undefined {
  const normalized = identifier.toLowerCase();
  const ordered = [...courseIdSchema.options].sort((a, b) => b.length - a.length);
  return ordered.find((id) => {
    const prefix = `${id.toLowerCase()}-`;
    return normalized === id.toLowerCase() || normalized.startsWith(prefix);
  });
}
