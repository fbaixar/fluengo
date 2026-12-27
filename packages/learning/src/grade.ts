// Correção pura: ignora maiúsculas, pontuação e espaços; acento diferente gera aviso.
import type { Answer, Step } from '@fluengo/contracts';

export type Grade = 'correct' | 'accent' | 'incorrect';

function normalize(value: string): string {
  return (
    value
      .normalize('NFC')
      .toLowerCase()
      // Apóstrofo some ("I'm" = "Im"); o resto da pontuação separa palavras.
      .replace(/['’‘`´]/g, '')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .trim()
  );
}

const stripAccents = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '');

export function gradeText(
  answer: string,
  accepted: readonly string[],
): { result: Grade; matched?: string } {
  const given = normalize(answer);
  if (given !== '') {
    const exact = accepted.find((item) => normalize(item) === given);
    if (exact !== undefined) return { result: 'correct', matched: exact };
    const plain = stripAccents(given);
    const close = accepted.find((item) => stripAccents(normalize(item)) === plain);
    if (close !== undefined) return { result: 'accent', matched: close };
  }
  return { result: 'incorrect' };
}

const verdict = (ok: boolean): Grade => (ok ? 'correct' : 'incorrect');

/** Cada peça só pode ser usada quantas vezes aparece; a sequência é comparada peça a peça. */
function gradeOrder(
  available: readonly string[],
  answers: readonly (readonly string[])[],
  given: readonly string[],
): Grade {
  const left = [...available];
  for (const token of given) {
    const at = left.indexOf(token);
    if (at < 0) return 'incorrect';
    left.splice(at, 1);
  }
  const matches = (same: (a: string, b: string) => boolean) =>
    answers.some(
      (answer) => answer.length === given.length && answer.every((t, i) => same(t, given[i]!)),
    );
  if (matches((a, b) => normalize(a) === normalize(b))) return 'correct';
  const plain = (token: string) => stripAccents(normalize(token));
  return matches((a, b) => plain(a) === plain(b)) ? 'accent' : 'incorrect';
}

export function gradeStep(step: Step, answer: Answer): Grade | 'skipped' {
  if (step.type !== answer.type) {
    throw new Error(`Resposta "${answer.type}" não serve para o passo "${step.type}".`);
  }
  switch (step.type) {
    case 'choose':
    case 'listen':
      return verdict((answer as { optionId: string }).optionId === step.answerId);
    case 'order': {
      const { tokens } = answer as Extract<Answer, { type: 'order' }>;
      return gradeOrder(step.tokens, step.answers, tokens);
    }
    case 'type':
      return gradeText((answer as Extract<Answer, { type: 'type' }>).text, step.accepted).result;
    case 'match': {
      const { pairs } = answer as Extract<Answer, { type: 'match' }>;
      const key = (pair: { target: string; pt: string }) => JSON.stringify([pair.target, pair.pt]);
      const given = new Set(pairs.map(key));
      return verdict(
        pairs.length === step.pairs.length && step.pairs.every((pair) => given.has(key(pair))),
      );
    }
    case 'speak': {
      const { transcript, skipped } = answer as Extract<Answer, { type: 'speak' }>;
      if (skipped) return 'skipped';
      // Acento vem do reconhecedor, não da pessoa: não gera aviso.
      return verdict(gradeText(transcript ?? '', [step.target]).result !== 'incorrect');
    }
    default:
      throw new Error(`O passo "${answer.type}" não é um exercício.`);
  }
}
