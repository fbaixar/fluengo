// @vitest-environment jsdom
import { StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AnswerResponse, ReviewItem } from '@fluengo/contracts';
import { reviewAnswerRequestSchema } from '@fluengo/contracts';
import { ReviewSession } from './ReviewSession.tsx';
import type { ReviewAnswerRequest } from './ReviewSession.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const item = (overrides: Partial<ReviewItem> = {}): ReviewItem => ({
  itemId: 'en-hello',
  vocabularyId: 'en-hello',
  target: 'hello',
  pt: 'olá',
  dueOn: '2026-12-27',
  ...overrides,
});

const answer = (
  request: ReviewAnswerRequest,
  result: AnswerResponse['result'] = 'correct',
  xpAwarded = 1,
): AnswerResponse => ({ eventId: request.eventId, result, xpAwarded });

const ID_ONE = '11111111-1111-4111-8111-111111111111';
const ID_TWO = '22222222-2222-4222-8222-222222222222';
const ID_THREE = '33333333-3333-4333-8333-333333333333';

const noopHold = () => undefined;
const noopSettled = () => undefined;

const typeAndCheck = (text: string, detail = 0) => {
  const input = screen.getByLabelText(/sua resposta/i);
  fireEvent.change(input, { target: { value: text } });
  const button = screen.getByRole('button', { name: /Conferir|Tentar de novo/ });
  fireEvent.click(button, detail === 0 ? { detail: 0 } : { detail: 1, clientX: 60, clientY: 120 });
};

describe('ReviewSession', () => {
  it('mostra estado gentil quando a fila do dia está vazia', () => {
    const onSubmit = vi.fn();
    render(
      <ReviewSession items={[]} onSubmit={onSubmit} onHold={noopHold} onSettled={noopSettled} />,
    );

    expect(screen.getByRole('heading', { name: /Nada para revisar hoje/i })).toBeTruthy();
    expect(screen.getByText(/em dia/i)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('limita a fila a 20 itens por dia', () => {
    const items = Array.from({ length: 25 }, (_, i) =>
      item({
        itemId: `en-word-${i}`,
        vocabularyId: `en-word-${i}`,
        target: `word${i}`,
        pt: `palavra${i}`,
      }),
    );
    render(
      <ReviewSession items={items} onSubmit={vi.fn()} onHold={noopHold} onSettled={noopSettled} />,
    );

    expect(screen.getByText('1 de 20')).toBeTruthy();
    const progress = screen.getByRole('progressbar', { name: /progresso da revisão/i });
    expect(progress.getAttribute('max')).toBe('20');
  });

  it('corrige, envia o reviewAnswer do contrato e mostra o resumo final', async () => {
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request));
    render(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        onHold={noopHold}
        onSettled={noopSettled}
        createEventId={() => ID_ONE}
        now={() => new Date('2026-12-27T12:00:00.000Z')}
      />,
    );

    expect(screen.getByRole('heading', { name: /Como se diz “olá”/i })).toBeTruthy();
    typeAndCheck('hello');

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const request = onSubmit.mock.calls[0]![0];
    expect(reviewAnswerRequestSchema.parse(request)).toEqual({
      eventId: ID_ONE,
      itemId: 'en-hello',
      text: 'hello',
      occurredAt: '2026-12-27T12:00:00.000Z',
    });
    expect(await screen.findByText(/Acerto!/i)).toBeTruthy();
    expect(await screen.findByText(/Resposta enviada/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { name: 'Revisão concluída' })).toBeTruthy();
    expect(screen.getByText(/Acertos: 1/)).toBeTruthy();
    expect(screen.getByText(/XP recebido: 1/)).toBeTruthy();
  });

  it('chama onHold uma vez antes do envio e onSettled quando o servidor aceita', async () => {
    const order: string[] = [];
    const onHold = vi.fn(async (request: ReviewAnswerRequest) => {
      order.push(`hold:${request.eventId}`);
    });
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => {
      order.push(`send:${request.eventId}`);
      return answer(request);
    });
    const onSettled = vi.fn((eventId: string) => {
      order.push(`settled:${eventId}`);
    });
    render(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        createEventId={() => ID_ONE}
      />,
    );

    typeAndCheck('hello');
    await screen.findByText(/Resposta enviada/);

    expect(order).toEqual([`hold:${ID_ONE}`, `send:${ID_ONE}`, `settled:${ID_ONE}`]);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(onHold).toHaveBeenCalledWith(onSubmit.mock.calls[0]![0]);
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledWith(ID_ONE);
  });

  it('dá pista na primeira falha, nova tentativa e explicação na segunda', async () => {
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'incorrect', 0));
    render(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        onHold={noopHold}
        onSettled={noopSettled}
        createEventId={() => ID_ONE}
      />,
    );

    typeAndCheck('hola');
    expect(screen.getByText(/Começa com “h” e tem 5 letras/)).toBeTruthy();
    expect(screen.queryByText(/A resposta certa é/)).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
    expect((screen.getByLabelText(/sua resposta/i) as HTMLInputElement).disabled).toBe(false);

    typeAndCheck('helo');
    expect(await screen.findByText(/A resposta certa é “hello”/)).toBeTruthy();
    expect(screen.getByText(/Sua resposta: “helo”/)).toBeTruthy();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0].text).toBe('helo');
    expect(onSubmit.mock.calls[0]![0].eventId).toBe(ID_ONE);

    await screen.findByText(/Resposta enviada/);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { name: 'Revisão concluída' })).toBeTruthy();
    expect(screen.getByText(/Para rever: 1/)).toBeTruthy();
  });

  it('trata falta de acento como aviso, não como erro', async () => {
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'accent', 1));
    render(
      <ReviewSession
        items={[item({ itemId: 'es-manana', target: 'mañana', pt: 'amanhã' })]}
        onSubmit={onSubmit}
        onHold={noopHold}
        onSettled={noopSettled}
        createEventId={() => ID_ONE}
        course="es-CO"
      />,
    );

    typeAndCheck('manana');
    expect(await screen.findByText(/Quase!/i)).toBeTruthy();
    expect(screen.getByText(/Só faltou o acento: “mañana”/)).toBeTruthy();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));

    await screen.findByText(/Resposta enviada/);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText(/Acertos: 1/)).toBeTruthy();
  });

  it('funciona também com efeitos repetidos do StrictMode', async () => {
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request));
    const onHold = vi.fn();
    render(
      <StrictMode>
        <ReviewSession
          items={[item()]}
          onSubmit={onSubmit}
          onHold={onHold}
          onSettled={noopSettled}
          createEventId={() => ID_ONE}
        />
      </StrictMode>,
    );

    typeAndCheck('hello');
    expect(await screen.findByText(/Resposta enviada/)).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  it('falha ao enviar mantém a resposta e reenvia com o mesmo eventId', async () => {
    const createEventId = vi
      .fn<() => string>()
      .mockReturnValueOnce(ID_ONE)
      .mockReturnValueOnce(ID_TWO);
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi
      .fn<(request: ReviewAnswerRequest) => Promise<AnswerResponse>>()
      .mockRejectedValueOnce(new Error('falha'))
      .mockImplementationOnce(async (request) => answer(request));
    render(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        createEventId={createEventId}
      />,
    );

    typeAndCheck('hello');
    expect(await screen.findByText(/Não deu para enviar agora/)).toBeTruthy();
    expect(screen.getByText(/Sua resposta: “hello”/)).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const first = onSubmit.mock.calls[0]![0];
    expect(onHold).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    const second = onSubmit.mock.calls[1]![0];
    expect(second).toEqual(first);
    expect(second.eventId).toBe(ID_ONE);
    expect(createEventId).toHaveBeenCalledTimes(1);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(reviewAnswerRequestSchema.parse(second)).toEqual(first);

    expect(await screen.findByText(/Resposta enviada/)).toBeTruthy();
    expect(screen.queryByText(/Não deu para enviar agora/)).toBeNull();
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledWith(ID_ONE);
  });

  it('sem conexão guarda a resposta e reenvia com o mesmo eventId quando volta', async () => {
    const createEventId = vi.fn(() => ID_ONE);
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request));
    const { rerender } = render(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        online={false}
        createEventId={createEventId}
      />,
    );

    expect(
      screen.getByText(/Você está sem conexão\. Pode responder e tentar enviar depois/),
    ).toBeTruthy();
    typeAndCheck('hello');
    expect(await screen.findByText(/Sua resposta está guardada para enviar depois/)).toBeTruthy();
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(createEventId).toHaveBeenCalledTimes(1);

    rerender(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        online
        createEventId={createEventId}
      />,
    );
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0].eventId).toBe(ID_ONE);
    expect(onSubmit.mock.calls[0]![0].itemId).toBe('en-hello');
    expect(createEventId).toHaveBeenCalledTimes(1);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Resposta enviada/)).toBeTruthy();
    expect(onSettled).toHaveBeenCalledWith(ID_ONE);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { name: 'Revisão concluída' })).toBeTruthy();
    expect(screen.queryByText(/aguardando envio/)).toBeNull();
  });

  it('ignora segundo toque rápido em Continuar e deixa o teclado disponível', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request));
    render(
      <ReviewSession
        items={[
          item(),
          item({ itemId: 'en-bye', vocabularyId: 'en-bye', target: 'bye', pt: 'tchau' }),
        ]}
        onSubmit={onSubmit}
        onHold={noopHold}
        onSettled={noopSettled}
        createEventId={() => ID_ONE}
      />,
    );

    typeAndCheck('hello', 1);
    const continueButton = await screen.findByRole('button', { name: 'Continuar' });
    await screen.findByText(/Resposta enviada/);

    nowSpy.mockReturnValue(1250);
    fireEvent.click(continueButton, { detail: 1, clientX: 62, clientY: 121 });
    expect(screen.getByText('1 de 2')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Como se diz “olá”/i })).toBeTruthy();

    fireEvent.click(continueButton, { detail: 0 });
    expect(screen.getByText('2 de 2')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();
  });

  it('congela a fila ao começar e ignora mudanças no meio da sessão', async () => {
    const first = item();
    const second = item({ itemId: 'en-bye', vocabularyId: 'en-bye', target: 'bye', pt: 'tchau' });
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request));
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const { rerender } = render(
      <ReviewSession
        items={[first, second]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        online={false}
        createEventId={() => ID_ONE}
      />,
    );

    typeAndCheck('hello');
    expect(await screen.findByText(/Sua resposta está guardada para enviar depois/)).toBeTruthy();
    expect(screen.getByText('1 de 2')).toBeTruthy();

    rerender(
      <ReviewSession
        items={[second]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        online={false}
        createEventId={() => ID_ONE}
      />,
    );
    expect(screen.getByText(/Sua resposta está guardada para enviar depois/)).toBeTruthy();
    expect(screen.getByText('1 de 2')).toBeTruthy();
    expect(screen.getByText(/Sua resposta: “hello”/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('2 de 2')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/sua resposta/i), { target: { value: 'by' } });
    rerender(
      <ReviewSession
        items={[]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        online={false}
        createEventId={() => ID_ONE}
      />,
    );
    expect(screen.getByText('2 de 2')).toBeTruthy();
    expect((screen.getByLabelText(/sua resposta/i) as HTMLInputElement).value).toBe('by');
  });

  it('abre normalmente uma fila que chega depois de uma vazia', () => {
    const first = item();
    const second = item({ itemId: 'en-bye', vocabularyId: 'en-bye', target: 'bye', pt: 'tchau' });
    const onSubmit = vi.fn();
    const { rerender } = render(
      <ReviewSession items={[]} onSubmit={onSubmit} onHold={noopHold} onSettled={noopSettled} />,
    );

    expect(screen.getByRole('heading', { name: /Nada para revisar hoje/i })).toBeTruthy();
    rerender(
      <ReviewSession
        items={[first, second]}
        onSubmit={onSubmit}
        onHold={noopHold}
        onSettled={noopSettled}
      />,
    );
    expect(screen.getByRole('heading', { name: /Como se diz “olá”/i })).toBeTruthy();
    expect(screen.getByText('1 de 2')).toBeTruthy();
  });

  it('aceita uma fila nova depois de terminar o resumo', async () => {
    const first = item();
    const second = item({ itemId: 'en-bye', vocabularyId: 'en-bye', target: 'bye', pt: 'tchau' });
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request));
    const props = {
      onSubmit,
      onHold: noopHold,
      onSettled: noopSettled,
    };
    const { rerender } = render(
      <ReviewSession items={[first]} createEventId={() => ID_ONE} {...props} />,
    );

    typeAndCheck('hello');
    await screen.findByText(/Resposta enviada/);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { name: 'Revisão concluída' })).toBeTruthy();

    rerender(<ReviewSession items={[second]} createEventId={() => ID_TWO} {...props} />);
    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();
    expect(screen.getByText('1 de 1')).toBeTruthy();
  });

  it('se onHold falhar, não diz que a resposta está guardada', async () => {
    const onHold = vi.fn(() => {
      throw new Error('sem espaço');
    });
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request));
    const onSettled = vi.fn();
    render(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        online={false}
        createEventId={() => ID_ONE}
      />,
    );

    typeAndCheck('hello');
    expect(
      await screen.findByText(/Não foi possível salvar sua resposta no aparelho/),
    ).toBeTruthy();
    expect(screen.queryByText(/guardad/i)).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onHold).toHaveBeenCalledTimes(1);

    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });

  it('se onHold e o envio falharem, não promete que guardou e mantém o envio', async () => {
    const onHold = vi.fn(async () => {
      throw new Error('armazenamento cheio');
    });
    const onSubmit = vi
      .fn<(request: ReviewAnswerRequest) => Promise<AnswerResponse>>()
      .mockRejectedValueOnce(new Error('falha'))
      .mockImplementationOnce(async (request) => answer(request));
    const onSettled = vi.fn();
    render(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        createEventId={() => ID_ONE}
      />,
    );

    typeAndCheck('hello');
    expect(
      await screen.findByText(/Não deu para enviar nem salvar sua resposta no aparelho/),
    ).toBeTruthy();
    expect(screen.queryByText(/guardad/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1]![0].eventId).toBe(ID_ONE);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Resposta enviada/)).toBeTruthy();
    expect(onSettled).toHaveBeenCalledWith(ID_ONE);
  });

  it('reenvia pendências antigas com o mesmo eventId e chama onSettled', async () => {
    const old: ReviewAnswerRequest = {
      eventId: ID_TWO,
      itemId: 'en-old',
      text: 'olá',
      occurredAt: '2026-12-26T12:00:00.000Z',
    };
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'correct', 0));
    const props = { onSubmit, onHold, onSettled, pending: [old] };
    const { rerender } = render(<ReviewSession items={[]} {...props} />);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual(old);
    expect(reviewAnswerRequestSchema.parse(onSubmit.mock.calls[0]![0])).toEqual(old);
    expect(onHold).not.toHaveBeenCalled();
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(ID_TWO));
    expect(onSettled).toHaveBeenCalledTimes(1);

    rerender(<ReviewSession items={[]} {...props} />);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('reenvia pendência antiga quando a conexão volta', async () => {
    const old: ReviewAnswerRequest = {
      eventId: ID_THREE,
      itemId: 'en-old',
      text: 'bye',
      occurredAt: '2026-12-26T12:00:00.000Z',
    };
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'correct', 0));
    const props = { onSubmit, onHold, onSettled, pending: [old] };
    const { rerender } = render(<ReviewSession items={[]} online={false} {...props} />);

    expect(onSubmit).not.toHaveBeenCalled();
    rerender(<ReviewSession items={[]} online {...props} />);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual(old);
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(ID_THREE));
    expect(onHold).not.toHaveBeenCalled();
  });

  it('tira da fila o item com pendência antiga sem criar outro eventId', async () => {
    const first = item();
    const second = item({
      itemId: 'en-bye',
      vocabularyId: 'en-bye',
      target: 'bye',
      pt: 'tchau',
    });
    const old: ReviewAnswerRequest = {
      eventId: ID_TWO,
      itemId: 'en-hello',
      text: 'hello',
      occurredAt: '2026-12-26T12:00:00.000Z',
    };
    const createEventId = vi.fn(() => ID_ONE);
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'correct', 0));
    const props = {
      items: [first, second],
      pending: [old],
      onSubmit,
      onHold,
      onSettled,
      createEventId,
    };
    render(<ReviewSession {...props} />);

    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();
    expect(screen.getByText('1 de 1')).toBeTruthy();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual(old);
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(ID_TWO));
    expect(createEventId).not.toHaveBeenCalled();

    typeAndCheck('bye');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1]![0].itemId).toBe('en-bye');
    expect(onSubmit.mock.calls[1]![0].eventId).toBe(ID_ONE);
    expect(createEventId).toHaveBeenCalledTimes(1);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();
  });

  it('mantém o item pendente fora da fila ao desmontar e remontar com a fila desatualizada', async () => {
    const first = item();
    const second = item({
      itemId: 'en-bye',
      vocabularyId: 'en-bye',
      target: 'bye',
      pt: 'tchau',
    });
    const old: ReviewAnswerRequest = {
      eventId: ID_TWO,
      itemId: 'en-hello',
      text: 'hello',
      occurredAt: '2026-12-26T12:00:00.000Z',
    };
    const createEventId = vi.fn(() => ID_ONE);
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'correct', 0));
    const props = {
      items: [first, second],
      pending: [old],
      onSubmit,
      onHold,
      onSettled,
      createEventId,
    };

    const firstMount = render(<ReviewSession {...props} />);
    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual(old);
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    firstMount.unmount();

    render(<ReviewSession {...props} />);
    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1]![0]).toEqual(old);
    expect(createEventId).not.toHaveBeenCalled();
  });

  it('mostra pendência que falhou com a fila vazia e reenvia com o mesmo eventId', async () => {
    const old: ReviewAnswerRequest = {
      eventId: ID_TWO,
      itemId: 'en-old',
      text: 'hello',
      occurredAt: '2026-12-26T12:00:00.000Z',
    };
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi
      .fn<(request: ReviewAnswerRequest) => Promise<AnswerResponse>>()
      .mockRejectedValueOnce(new Error('falha'))
      .mockImplementationOnce(async (request) => answer(request, 'correct', 0));
    render(
      <ReviewSession
        items={[]}
        pending={[old]}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
      />,
    );

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Não deu para enviar agora/)).toBeTruthy();
    expect(screen.getByText(/1 resposta aguardando envio/)).toBeTruthy();
    expect(screen.queryByText(/em dia/i)).toBeNull();
    expect(screen.queryByRole('heading', { name: /Nada para revisar hoje/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1]![0]).toEqual(old);
    expect(onSubmit.mock.calls[1]![0].eventId).toBe(ID_TWO);
    expect(await screen.findByRole('heading', { name: /Nada para revisar hoje/i })).toBeTruthy();
    expect(screen.getByText(/Você está em dia/)).toBeTruthy();
    expect(onSettled).toHaveBeenCalledWith(ID_TWO);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('na reconexão tenta de novo pendência que falhou com a rede ligada', async () => {
    const old: ReviewAnswerRequest = {
      eventId: ID_THREE,
      itemId: 'en-old',
      text: 'hello',
      occurredAt: '2026-12-26T12:00:00.000Z',
    };
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi
      .fn<(request: ReviewAnswerRequest) => Promise<AnswerResponse>>()
      .mockRejectedValueOnce(new Error('rede'))
      .mockImplementationOnce(async (request) => answer(request, 'correct', 0));
    const props = { items: [], pending: [old], onSubmit, onHold, onSettled };
    const { rerender } = render(<ReviewSession online {...props} />);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Não deu para enviar agora/)).toBeTruthy();
    rerender(<ReviewSession online={false} {...props} />);
    rerender(<ReviewSession online {...props} />);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1]![0]).toEqual(old);
    expect(await screen.findByText(/Você está em dia/)).toBeTruthy();
    expect(onSettled).toHaveBeenCalledWith(ID_THREE);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('não reoferece item já respondido quando pending limpa antes de items atualizar', async () => {
    const first = item();
    const second = item({
      itemId: 'en-bye',
      vocabularyId: 'en-bye',
      target: 'bye',
      pt: 'tchau',
    });
    const old: ReviewAnswerRequest = {
      eventId: ID_TWO,
      itemId: 'en-hello',
      text: 'hello',
      occurredAt: '2026-12-26T12:00:00.000Z',
    };
    const createEventId = vi.fn(() => ID_ONE);
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'correct', 0));
    let updateItems: (next: ReviewItem[]) => void = () => undefined;

    function Parent() {
      const [items, setItems] = useState<ReviewItem[]>([first]);
      const [pending, setPending] = useState<ReviewAnswerRequest[]>([old]);
      updateItems = setItems;
      return (
        <ReviewSession
          items={items}
          pending={pending}
          onSubmit={onSubmit}
          onHold={onHold}
          onSettled={(eventId: string) => {
            onSettled(eventId);
            setPending([]);
          }}
          createEventId={createEventId}
        />
      );
    }

    const { unmount } = render(<Parent />);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual(old);
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(ID_TWO));
    expect(await screen.findByRole('heading', { name: /Nada para revisar hoje/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();
    expect(screen.queryByText('1 de 1')).toBeNull();

    // Chegada atrasada de items ainda com A não reoferece A nem cria outro eventId.
    act(() => updateItems([first]));
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();
    expect(screen.getByRole('heading', { name: /Nada para revisar hoje/i })).toBeTruthy();
    expect(createEventId).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // Fila nova com B abre normalmente.
    act(() => updateItems([second]));
    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();
    expect(screen.getByText('1 de 1')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // Outra sessão (nova montagem) pode receber A do servidor de verdade.
    unmount();
    const onSubmitNext = vi.fn(async (request: ReviewAnswerRequest) =>
      answer(request, 'correct', 0),
    );
    render(
      <ReviewSession
        items={[first]}
        pending={[]}
        onSubmit={onSubmitNext}
        onHold={onHold}
        onSettled={onSettled}
        createEventId={createEventId}
      />,
    );
    expect(screen.getByRole('heading', { name: /Como se diz “olá”/i })).toBeTruthy();
    expect(screen.getByText('1 de 1')).toBeTruthy();
  });

  it('também mantém a exclusão quando items chega antes de pending limpar', async () => {
    const first = item();
    const second = item({
      itemId: 'en-bye',
      vocabularyId: 'en-bye',
      target: 'bye',
      pt: 'tchau',
    });
    const old: ReviewAnswerRequest = {
      eventId: ID_TWO,
      itemId: 'en-hello',
      text: 'hello',
      occurredAt: '2026-12-26T12:00:00.000Z',
    };
    const createEventId = vi.fn(() => ID_ONE);
    const onHold = vi.fn();
    const onSettled = vi.fn();
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'correct', 0));

    const view = (items: ReviewItem[], pending: ReviewAnswerRequest[]) => (
      <ReviewSession
        items={items}
        pending={pending}
        onSubmit={onSubmit}
        onHold={onHold}
        onSettled={onSettled}
        createEventId={createEventId}
      />
    );
    const { rerender } = render(view([first], [old]));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(ID_TWO));

    // items chega antes de pending limpar, já com B.
    rerender(view([first, second], [old]));
    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();

    // pending limpa atrasado com items ainda contendo A; A continua fora.
    rerender(view([first, second], []));
    expect(screen.getByRole('heading', { name: /Como se diz “tchau”/i })).toBeTruthy();
    expect(screen.getByText('1 de 1')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Como se diz “olá”/i })).toBeNull();
    expect(createEventId).not.toHaveBeenCalled();
  });
});
