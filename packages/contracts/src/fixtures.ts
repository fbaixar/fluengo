// Exemplos usados pelos testes dos pacotes.
const help = { hint: 'Pense no cumprimento.', explain: 'É a forma usual.' };

export const sampleSteps = {
  teach: { id: 's01', type: 'teach', target: 'hello', pt: 'olá' },
  tip: { id: 's02', type: 'tip', kind: 'cultura', title: 'Sorria', body: 'Cumprimente sorrindo.' },
  dialogue: {
    id: 's03',
    type: 'dialogue',
    lines: [{ speaker: 'Ana', target: 'Hello!', pt: 'Olá!' }],
  },
  choose: {
    id: 's04',
    type: 'choose',
    prompt: 'Como se diz olá?',
    options: [
      { id: 'a', text: 'hello' },
      { id: 'b', text: 'bye' },
    ],
    answerId: 'a',
    ...help,
  },
  listen: {
    id: 's05',
    type: 'listen',
    target: 'bye',
    prompt: 'O que você ouviu?',
    options: [
      { id: 'a', text: 'olá' },
      { id: 'b', text: 'tchau' },
    ],
    answerId: 'b',
    ...help,
  },
  order: {
    id: 's06',
    type: 'order',
    pt: 'Eu sou a Ana.',
    tokens: ['Ana', 'am', 'I', "I'm"],
    answers: [
      ['I', 'am', 'Ana'],
      ["I'm", 'Ana'],
    ],
    ...help,
  },
  type: { id: 's07', type: 'type', pt: 'olá', accepted: ['hello', 'hi'], ...help },
  match: {
    id: 's08',
    type: 'match',
    pairs: [
      { target: 'hello', pt: 'olá' },
      { target: 'bye', pt: 'tchau' },
      { target: 'thanks', pt: 'obrigado' },
    ],
    ...help,
  },
  speak: { id: 's09', type: 'speak', target: 'Nice to meet you', pt: 'Prazer', ...help },
};
