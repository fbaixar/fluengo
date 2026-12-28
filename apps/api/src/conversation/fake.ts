// Provedor falso: testes e desenvolvimento sem chave.
import type { ConversationProvider } from './provider.ts';

const lines: Record<string, [string, string, string, string]> = {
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

export function fakeProvider(): ConversationProvider {
  return {
    async turn({ target }) {
      const [text, translation, answer, answerTranslation] = lines[target] ?? lines['en-US']!;
      return {
        reply: { text, translation },
        suggestion: { text: answer, translation: answerTranslation },
      };
    },
    async summary({ messages }) {
      const said = messages.find((message) => message.from === 'student')!.text;
      return {
        corrections: [{ said, better: `${said}, please`, why: 'Exemplo do provedor de teste.' }],
        // Uma palavra da própria conversa: o servidor descarta as outras.
        words: [{ word: said.split(' ').at(-1)!, translation: 'exemplo' }],
      };
    },
  };
}
