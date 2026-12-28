import { describe, expect, it } from 'vitest';
import { makeDetail } from '../progress/testing.ts';
import {
  audienceHtmlLang,
  audienceLanguageName,
  courseAudience,
  courseIdFromPrefix,
  courseTargetLocale,
  targetHtmlLang,
  targetLanguageName,
  voiceLocales,
} from './course.ts';

describe('dados de idioma do curso', () => {
  it.each([
    ['en', 'pt-BR', 'en-US', 'en', 'pt-BR', 'inglês', 'português'],
    ['es-CO', 'pt-BR', 'es-CO', 'es-CO', 'pt-BR', 'espanhol', 'português'],
    ['en-es', 'es-CO', 'en-US', 'en', 'es-CO', 'inglês', 'espanhol'],
    ['pt-BR', 'es-CO', 'pt-BR', 'pt-BR', 'es-CO', 'português', 'espanhol'],
  ] as const)(
    '%s: público %s, voz %s, lang alvo %s, lang tradução %s',
    (id, from, locale, htmlTarget, htmlAudience, targetName, audienceName) => {
      const course = makeDetail(id).course;
      expect(courseAudience(course)).toBe(from);
      expect(courseTargetLocale(course)).toBe(locale);
      expect(targetHtmlLang(course)).toBe(htmlTarget);
      expect(audienceHtmlLang(course)).toBe(htmlAudience);
      expect(targetLanguageName(course)).toBe(targetName);
      expect(audienceLanguageName(course)).toBe(audienceName);
      expect(voiceLocales(course)[0]).toBe(locale);
    },
  );

  it('reconhece prefixos de unidades, lições e histórias dos quatro cursos', () => {
    expect(courseIdFromPrefix('en-pre-a1-u01-l01')).toBe('en');
    expect(courseIdFromPrefix('es-co-pre-a1-u01')).toBe('es-CO');
    expect(courseIdFromPrefix('en-es-pre-a1-u01-l01')).toBe('en-es');
    expect(courseIdFromPrefix('pt-BR-pre-a1-u01-l01')).toBe('pt-BR');
    expect(courseIdFromPrefix('outro')).toBeUndefined();
  });
});
