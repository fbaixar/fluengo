// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, languageHeaders, plural } from './locale.ts';
import { copy } from './messages/ui.ts';

afterEach(() => applyLocale('pt-BR'));

describe('plural e formato pelo idioma', () => {
  it('trata zero como plural em português e espanhol', () => {
    applyLocale('pt-BR');
    expect([0, 1, 2].map((n) => plural(n, 'palavra', 'palavras'))).toEqual([
      'palavras',
      'palavra',
      'palavras',
    ]);
    applyLocale('es-CO');
    expect([0, 1, 2].map((n) => plural(n, 'palabra', 'palabras'))).toEqual([
      'palabras',
      'palabra',
      'palabras',
    ]);
  });

  it('antes da escolha deixa o Accept-Language para o navegador', () => {
    applyLocale(null);
    expect(languageHeaders()).toEqual({});
    applyLocale('es-CO');
    expect(languageHeaders()).toEqual({ 'Accept-Language': 'es-CO' });
    applyLocale('pt-BR');
    expect(languageHeaders()).toEqual({ 'Accept-Language': 'pt-BR' });
  });
});

describe('avisos de envio em espanhol', () => {
  it.each([
    [
      0,
      '0 registros pendientes de envío.',
      'Sin conexión. Faltan por enviar 0 registros. Están guardados en este dispositivo.',
      'No pudimos enviar los datos. Faltan por enviar 0 registros.',
    ],
    [
      1,
      '1 registro pendiente de envío.',
      'Sin conexión. Falta por enviar 1 registro. Está guardado en este dispositivo.',
      'No pudimos enviar los datos. Falta por enviar 1 registro.',
    ],
    [
      2,
      '2 registros pendientes de envío.',
      'Sin conexión. Faltan por enviar 2 registros. Están guardados en este dispositivo.',
      'No pudimos enviar los datos. Faltan por enviar 2 registros.',
    ],
  ])('%i registro(s)', (n, waiting, offline, failed) => {
    applyLocale('es-CO');
    expect(copy().esperandoEnvio(n)).toBe(waiting);
    expect(copy().semConexaoFaltaEnviarGuardadoNeste(n)).toBe(offline);
    expect(copy().naoDeuParaEnviarAgoraFalta(n)).toBe(failed);
    expect(copy().aContaDesteNavegadorMudouOu(n)).toContain(
      offline.replace(/^Sin conexión\. /, ''),
    );
  });
});
