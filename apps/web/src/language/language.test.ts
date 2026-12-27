import { describe, expect, it } from 'vitest';
import { decideInitialLanguage, isCourseForAudience } from './language.ts';

describe('idioma inicial', () => {
  it('usa a escolha salva antes do aparelho', () => {
    expect(decideInitialLanguage({ saved: 'es-CO', languages: ['pt-BR'] })).toEqual({
      source: 'saved',
      locale: 'es-CO',
    });
    expect(decideInitialLanguage({ saved: 'pt-BR', languages: ['es-CO'] })).toEqual({
      source: 'saved',
      locale: 'pt-BR',
    });
  });

  it('ignora escolha salva inválida e olha os idiomas do navegador', () => {
    expect(decideInitialLanguage({ saved: 'fr', languages: ['pt-PT'] })).toEqual({
      source: 'browser',
      locale: 'pt-BR',
    });
    expect(decideInitialLanguage({ saved: null, languages: ['pt'] })).toEqual({
      source: 'browser',
      locale: 'pt-BR',
    });
  });

  it('reconhece qualquer variante de português e de espanhol', () => {
    for (const language of ['pt-BR', 'pt-PT', 'pt', 'PT-br']) {
      expect(decideInitialLanguage({ languages: [language] })).toEqual({
        source: 'browser',
        locale: 'pt-BR',
      });
    }
    for (const language of ['es-CO', 'es-MX', 'es-419', 'es', 'ES-es']) {
      expect(decideInitialLanguage({ languages: [language] })).toEqual({
        source: 'browser',
        locale: 'es-CO',
      });
    }
  });

  it('procura o primeiro idioma atendido na ordem preferida da pessoa', () => {
    expect(decideInitialLanguage({ languages: ['en-US', 'pt-BR', 'es-CO'] })).toEqual({
      source: 'browser',
      locale: 'pt-BR',
    });
    expect(decideInitialLanguage({ languages: ['en-US', 'es-MX', 'pt-BR'] })).toEqual({
      source: 'browser',
      locale: 'es-CO',
    });
  });

  it('manda perguntar quando não há escolha nem idioma reconhecido', () => {
    expect(decideInitialLanguage({ languages: ['en-US', 'fr'] })).toEqual({
      source: 'ask',
      locale: null,
    });
    expect(decideInitialLanguage({ languages: [] })).toEqual({ source: 'ask', locale: null });
    expect(decideInitialLanguage()).toEqual({ source: 'ask', locale: null });
  });
});

describe('curso do público atual', () => {
  const en = { from: 'pt-BR' as const };
  const enEs = { from: 'es-CO' as const };

  it('compara o from do curso com o idioma de quem fala', () => {
    expect(isCourseForAudience(en, 'pt-BR')).toBe(true);
    expect(isCourseForAudience(enEs, 'pt-BR')).toBe(false);
    expect(isCourseForAudience(enEs, 'es-CO')).toBe(true);
    expect(isCourseForAudience(en, 'es-CO')).toBe(false);
    expect(isCourseForAudience('es-CO', 'es-CO')).toBe(true);
  });

  it('sem idioma atual não considera nenhum curso do público', () => {
    expect(isCourseForAudience(en, null)).toBe(false);
    expect(isCourseForAudience(en, undefined)).toBe(false);
  });
});
