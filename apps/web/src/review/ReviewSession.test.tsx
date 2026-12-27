// @vitest-environment jsdom
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const typeAndCheck = (text: string, detail = 0) => {
  const input = screen.getByLabelText(/sua resposta/i);
  fireEvent.change(input, { target: { value: text } });
  const button = screen.getByRole('button', { name: /Conferir|Tentar de novo/ });
  fireEvent.click(button, detail === 0 ? { detail: 0 } : { detail: 1, clientX: 60, clientY: 120 });
};

describe('ReviewSession', () => {
  it('mostra estado gentil quando a fila do dia está vazia', () => {
    const onSubmit = vi.fn();
    render(<ReviewSession items={[]} onSubmit={onSubmit} />);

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
    render(<ReviewSession items={items} onSubmit={vi.fn()} />);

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

  it('dá pista na primeira falha, nova tentativa e explicação na segunda', async () => {
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request, 'incorrect', 0));
    render(<ReviewSession items={[item()]} onSubmit={onSubmit} createEventId={() => ID_ONE} />);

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
    render(
      <StrictMode>
        <ReviewSession items={[item()]} onSubmit={onSubmit} createEventId={() => ID_ONE} />
      </StrictMode>,
    );

    typeAndCheck('hello');
    expect(await screen.findByText(/Resposta enviada/)).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('falha ao enviar mantém a resposta e reenvia com o mesmo eventId', async () => {
    const createEventId = vi
      .fn<() => string>()
      .mockReturnValueOnce(ID_ONE)
      .mockReturnValueOnce(ID_TWO);
    const onSubmit = vi
      .fn<(request: ReviewAnswerRequest) => Promise<AnswerResponse>>()
      .mockRejectedValueOnce(new Error('falha'))
      .mockImplementationOnce(async (request) => answer(request));
    render(<ReviewSession items={[item()]} onSubmit={onSubmit} createEventId={createEventId} />);

    typeAndCheck('hello');
    expect(await screen.findByText(/Não deu para enviar agora/)).toBeTruthy();
    expect(screen.getByText(/Sua resposta: “hello”/)).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const first = onSubmit.mock.calls[0]![0];

    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    const second = onSubmit.mock.calls[1]![0];
    expect(second).toEqual(first);
    expect(second.eventId).toBe(ID_ONE);
    expect(createEventId).toHaveBeenCalledTimes(1);
    expect(reviewAnswerRequestSchema.parse(second)).toEqual(first);

    expect(await screen.findByText(/Resposta enviada/)).toBeTruthy();
    expect(screen.queryByText(/Não deu para enviar agora/)).toBeNull();
  });

  it('sem conexão guarda a resposta e reenvia com o mesmo eventId quando volta', async () => {
    const createEventId = vi.fn(() => ID_ONE);
    const onSubmit = vi.fn(async (request: ReviewAnswerRequest) => answer(request));
    const { rerender } = render(
      <ReviewSession
        items={[item()]}
        onSubmit={onSubmit}
        online={false}
        createEventId={createEventId}
      />,
    );

    expect(
      screen.getByText(/Você está sem conexão\. Pode responder: guardamos suas respostas/),
    ).toBeTruthy();
    typeAndCheck('hello');
    expect(await screen.findByText(/Sua resposta está guardada para enviar depois/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(createEventId).toHaveBeenCalledTimes(1);

    rerender(
      <ReviewSession items={[item()]} onSubmit={onSubmit} online createEventId={createEventId} />,
    );
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0].eventId).toBe(ID_ONE);
    expect(onSubmit.mock.calls[0]![0].itemId).toBe('en-hello');
    expect(createEventId).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Resposta enviada/)).toBeTruthy();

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
});
