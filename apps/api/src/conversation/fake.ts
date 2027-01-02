// Provedor falso: testes e desenvolvimento sem chave.
import type { ConversationProvider } from './provider.ts';

export const lines: Record<string, [string, string, string, string]> = {
  'en-US': [
    'Nice! What do you like to do?',
    'Legal! O que você gosta de fazer?',
    'I like music.',
    'Eu gosto de música.',
  ],
  'es-CO': [
    '¡Qué chévere! ¿Qué te gusta hacer?',
    'Que legal! O que você gosta de fazer?',
    'Me gusta la música.',
    'Eu gosto de música.',
  ],
  'pt-BR': [
    'Que legal! O que você gosta de fazer?',
    '¡Qué chévere! ¿Qué te gusta hacer?',
    'Eu gosto de música.',
    'Me gusta la música.',
  ],
};

/** Mesmas falas com a tradução em inglês, para quem fala inglês. */
export const linesEn: Record<'es-CO' | 'pt-BR', [string, string, string, string]> = {
  'es-CO': [
    '¡Qué chévere! ¿Qué te gusta hacer?',
    'Nice! What do you like to do?',
    'Me gusta la música.',
    'I like music.',
  ],
  'pt-BR': [
    'Que legal! O que você gosta de fazer?',
    'Nice! What do you like to do?',
    'Eu gosto de música.',
    'I like music.',
  ],
};

/** Falas de italiano com a tradução no idioma de quem estuda. */
export const linesIt: Record<'pt-BR' | 'es-CO' | 'en-US', [string, string, string, string]> = {
  'pt-BR': [
    'Che bello! Cosa ti piace fare?',
    'Que legal! O que você gosta de fazer?',
    'Mi piace la musica.',
    'Eu gosto de música.',
  ],
  'es-CO': [
    'Che bello! Cosa ti piace fare?',
    '¡Qué chévere! ¿Qué te gusta hacer?',
    'Mi piace la musica.',
    'Me gusta la música.',
  ],
  'en-US': [
    'Che bello! Cosa ti piace fare?',
    'Nice! What do you like to do?',
    'Mi piace la musica.',
    'I like music.',
  ],
};

/** Textos de exemplo do resumo, por idioma do aluno. */
export const summaryExamples = {
  'pt-BR': { why: 'Exemplo do provedor de teste.', translation: 'exemplo' },
  'es-CO': { why: 'Ejemplo del proveedor de prueba.', translation: 'ejemplo' },
  'it-IT': { why: 'Esempio del servizio di prova.', translation: 'esempio' },
  'en-US': { why: 'Example from the test provider.', translation: 'example' },
} as const;

export function fakeProvider(): ConversationProvider {
  return {
    async turn({ target, learner }) {
      const selected =
        target === 'it-IT'
          ? linesIt[learner as keyof typeof linesIt]
          : learner === 'en-US' && (target === 'es-CO' || target === 'pt-BR')
            ? linesEn[target as 'es-CO' | 'pt-BR']
            : lines[target];
      const [text, translation, answer, answerTranslation] = selected ?? lines['en-US']!;
      return {
        reply: {
          text,
          translation: learner === 'it-IT' ? 'Che bello! Cosa ti piace fare?' : translation,
        },
        suggestion: {
          text: answer,
          translation: learner === 'it-IT' ? 'Mi piace la musica.' : answerTranslation,
        },
      };
    },
    async summary({ messages, learner }) {
      const said = messages.find((message) => message.from === 'student')!.text;
      const example =
        summaryExamples[learner as keyof typeof summaryExamples] ?? summaryExamples['pt-BR'];
      return {
        corrections: [{ said, better: `${said}, please`, why: example.why }],
        // Uma palavra da própria conversa: o servidor descarta as outras.
        words: [{ word: said.split(' ').at(-1)!, translation: example.translation }],
      };
    },
  };
}
