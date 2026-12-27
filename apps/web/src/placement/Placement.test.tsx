// @vitest-environment jsdom
import {
  placementAnswerRequestSchema,
  placementAnswerResponseSchema,
  placementStartResponseSchema,
  type CourseDetail,
} from '@fluengo/contracts';
import { placementBankSchema, toPlacementQuestion } from '@fluengo/contracts/placement-bank';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlacementTest } from './PlacementTest.tsx';
import type { PlacementAnswerResponse, PlacementStartResponse } from './types.ts';

const banks = Object.values(
  import.meta.glob('../../../../content/*/placement.json', { eager: true, import: 'default' }),
).map((file) => placementBankSchema.parse(file));
const bank = banks.find((b) => b.course === 'en')!;
const questions = bank.bands.flatMap((band) => band.questions).map(toPlacementQuestion);
const attemptId = '11111111-1111-4111-8111-111111111111';

const detail: CourseDetail = {
  course: { id: 'en', title: 'Inglês', locale: 'en-US', levels: ['pre-a1', 'a1'] },
  units: [1, 2].map((n) => ({
    id: `en-pre-a1-u0${n}`,
    course: 'en',
    level: 'pre-a1',
    order: n,
    title: `Unidade ${n}`,
    goal: 'Conversar',
    lessons: [
      {
        id: `en-pre-a1-u0${n}-l01`,
        order: 1,
        title: `Lição inicial ${n}`,
        goal: 'Cumprimentar',
        minutes: 4,
        review: 'ai-reviewed',
      },
    ],
  })),
};

const question = (index: number): PlacementStartResponse =>
  placementStartResponseSchema.parse({
    attemptId,
    number: index + 1,
    question: questions[index],
  });
const step = (index: number): PlacementAnswerResponse =>
  placementAnswerResponseSchema.parse({
    done: false,
    number: index + 1,
    question: questions[index],
  });
const result: PlacementAnswerResponse = {
  done: true,
  level: 'pre-a1',
  suggestedLessonId: 'en-pre-a1-u02-l01',
};

function setup(course = detail) {
  const onStart = vi.fn<() => Promise<PlacementStartResponse>>().mockResolvedValue(question(0));
  const onAnswer = vi
    .fn<Parameters<typeof PlacementTest>[0]['onAnswer']>()
    .mockResolvedValue(step(1));
  const onSkip = vi.fn();
  const onChoose = vi.fn();
  render(
    <PlacementTest
      detail={course}
      onStart={onStart}
      onAnswer={onAnswer}
      onSkip={onSkip}
      onChoose={onChoose}
    />,
  );
  return { onStart, onAnswer, onSkip, onChoose };
}
const press = (name: string | RegExp, init?: object) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }), init);
  });
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const prompt = (index: number) => screen.queryByText(questions[index]!.prompt);
const failure = (code: string) => Object.assign(new Error(code), { code });
const optionText = (index: number) => questions[index]!.options[0]!.text;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('apresentação', () => {
  it('deixa claro que é opcional e pode ser pulado', async () => {
    const { onSkip, onStart } = setup();
    expect(screen.getByText(/opcional/i)).toBeTruthy();
    await press('Pular e começar do início');
    expect(onSkip).toHaveBeenCalled();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('há banco real dos dois idiomas', () => {
    expect(banks.map((b) => b.course).sort()).toEqual(['en', 'es-CO']);
  });
});

describe('perguntas', () => {
  it('mostra uma por vez, com foco no título e “Não sei” separado', async () => {
    setup();
    await press('Fazer o teste');
    expect(heading()).toBe('Pergunta 1 de até 12');
    expect(document.activeElement?.textContent).toBe('Pergunta 1 de até 12');
    expect(prompt(0)).toBeTruthy();
    expect(prompt(1)).toBeNull();
    const dontKnow = screen.getByRole('button', { name: 'Não sei' });
    expect(screen.getByRole('group').contains(dontKnow)).toBe(false);
  });

  it('envia a alternativa escolhida, sem dizer se acertou', async () => {
    const { onAnswer } = setup();
    await press('Fazer o teste');
    await press('Continuar');
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('Escolha');
    await press(optionText(0));
    await press('Continuar');
    const sent = placementAnswerRequestSchema.parse(onAnswer.mock.calls[0]![0]);
    expect(sent).toEqual({
      attemptId,
      questionId: questions[0]!.questionId,
      optionId: questions[0]!.options[0]!.id,
    });
    expect(heading()).toBe('Pergunta 2 de até 12');
    expect(document.activeElement?.textContent).toBe('Pergunta 2 de até 12');
    expect(document.body.textContent).not.toMatch(/acert|errad|incorret|✓|×/i);
  });

  it('envia “Não sei” no formato do contrato', async () => {
    const { onAnswer } = setup();
    await press('Fazer o teste');
    await press('Não sei');
    expect(placementAnswerRequestSchema.parse(onAnswer.mock.calls[0]![0])).toMatchObject({
      dontKnow: true,
    });
  });

  it('o segundo toque rápido não pula pergunta, nem quando a resposta demora', async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const { onAnswer } = setup();
    await press('Fazer o teste');
    await press(optionText(0));
    let arrive!: (value: PlacementAnswerResponse) => void;
    onAnswer.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await press('Continuar', { detail: 1 });
    await press('Não sei', { detail: 1 });
    vi.advanceTimersByTime(1000);
    await press('Não sei', { detail: 1 });
    expect(onAnswer).toHaveBeenCalledTimes(1);
    await act(async () => arrive(step(1)));
    await press('Não sei', { detail: 1 });
    await press('Não sei', { detail: 2 });
    expect(onAnswer).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(400);
    await press('Não sei', { detail: 1 });
    expect(onAnswer).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['sem conexão', new TypeError('fetch'), /Sem conexão/],
    ['limite de uso', failure('RATE_LIMITED'), /Muitas tentativas/],
    ['falha do servidor', failure('INTERNAL_ERROR'), /Algo deu errado/],
  ])('%s: reenvia a mesma resposta sem pular pergunta', async (_name, error, message) => {
    const { onAnswer } = setup();
    await press('Fazer o teste');
    onAnswer.mockRejectedValueOnce(error);
    await press(optionText(0));
    await press('Continuar');
    expect(screen.getByRole('alert').textContent).toMatch(message);
    expect(prompt(0)).toBeTruthy();
    // A resposta já escolhida não muda enquanto não for entregue.
    await press('Não sei');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    await press('Enviar de novo');
    expect(onAnswer.mock.calls[1]![0]).toEqual(onAnswer.mock.calls[0]![0]);
    expect(heading()).toBe('Pergunta 2 de até 12');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['NOT_FOUND', 'VALIDATION_FAILED'])(
    'tentativa vencida (%s): recomeça do zero',
    async (code) => {
      const { onStart, onAnswer } = setup();
      await press('Fazer o teste');
      onAnswer.mockRejectedValueOnce(failure(code));
      await press('Não sei');
      expect(screen.getByRole('alert').textContent).toContain('venceu');
      expect(screen.queryByRole('button', { name: 'Enviar de novo' })).toBeNull();
      await press('Recomeçar o teste');
      expect(onStart).toHaveBeenCalledTimes(2);
      expect(heading()).toBe('Pergunta 1 de até 12');
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it('entende o erro do cliente da API, que informa só o tipo', async () => {
    const { onAnswer } = setup();
    await press('Fazer o teste');
    onAnswer.mockRejectedValueOnce(Object.assign(new Error(), { kind: 'not-found' }));
    await press('Não sei');
    expect(screen.getByRole('alert').textContent).toContain('venceu');
  });

  it('falha ao começar: avisa e tenta de novo, ou pula', async () => {
    const { onStart } = setup();
    onStart.mockRejectedValueOnce(new TypeError('fetch'));
    await press('Fazer o teste');
    expect(screen.getByRole('alert').textContent).toMatch(/Sem conexão/);
    expect(screen.getByRole('button', { name: 'Pular e começar do início' })).toBeTruthy();
    await press('Tentar de novo');
    expect(heading()).toBe('Pergunta 1 de até 12');
  });

  it('dá para sair no meio', async () => {
    const { onSkip } = setup();
    await press('Fazer o teste');
    await press('Pular o teste');
    expect(onSkip).toHaveBeenCalled();
  });
});

describe('resultado', () => {
  async function toResult() {
    const calls = setup();
    calls.onAnswer.mockResolvedValue(result);
    await press('Fazer o teste');
    await press('Não sei');
    return calls;
  }

  it('sugere o começo e permite aceitar', async () => {
    const { onChoose } = await toResult();
    expect(heading()).toBe('Sugestão de começo');
    expect(document.activeElement?.textContent).toBe('Sugestão de começo');
    expect(screen.getByText(/Lição inicial 2/)).toBeTruthy();
    expect(screen.getByText(/Pré-A1/)).toBeTruthy();
    await press('Começar por aqui');
    expect(onChoose).toHaveBeenCalledWith('en-pre-a1-u02-l01');
  });

  it('permite escolher livremente outro ponto', async () => {
    const { onChoose } = await toResult();
    await press('Escolher outro ponto');
    await press(/Unidade 1.*Lição inicial 1/);
    expect(onChoose).toHaveBeenCalledWith('en-pre-a1-u01-l01');
  });
});
