// @vitest-environment jsdom
import type { AnswerPost, Person, ProfileResponse, QuestionPost } from '@fluengo/contracts';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '../data/session.tsx';
import { QuestionsDialog } from './QuestionsDialog.tsx';

interface Call {
  path: string;
  query: string;
  url: string;
  method: string;
  body: Record<string, unknown> | undefined;
  headers: Headers;
}

type Handler = (call: Call) => Response | Promise<Response>;

const Q1 = '11111111-1111-4111-8111-111111111111';
const Q2 = '22222222-2222-4222-8222-222222222222';
const A1 = '33333333-3333-4333-8333-333333333333';
const A2 = '44444444-4444-4444-8444-444444444444';

const person = (publicId = 'FL-234567'): Person => ({
  publicId,
  fluiName: 'Luna-Flui',
  initial: 'L',
  country: 'BR',
  badges: [],
});

const makeAnswer = (id: string, overrides: Partial<AnswerPost> = {}): AnswerPost => ({
  id,
  text: 'Good morning!',
  createdAt: '2026-12-29T12:00:00.000Z',
  author: person('FL-345678'),
  mine: false,
  helped: false,
  ...overrides,
});

const makeQuestion = (id: string, overrides: Partial<QuestionPost> = {}): QuestionPost => ({
  id,
  text: 'Como se diz bom dia?',
  createdAt: '2026-12-29T12:00:00.000Z',
  author: person(),
  mine: false,
  answers: [],
  ...overrides,
});

const failure = (code: string, message: string, status = 400) =>
  Response.json({ error: { code, message } }, { status });

let calls: Call[];
let handler: Handler;

beforeEach(() => {
  calls = [];
  handler = () => new Response(null, { status: 204 });
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
  localStorage.setItem('fluengo.user', 'u1');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://site');
      const path = url.pathname.replace(/^\/api/, '');
      const call: Call = {
        path,
        query: url.search,
        url: String(input),
        method: init?.method ?? 'GET',
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
        headers: new Headers(init?.headers),
      };
      calls.push(call);
      if (path === '/session')
        return Response.json({ user: { id: 'u1', email: 'voce@example.com', role: 'user' } });
      if (path === '/device/registration')
        return Response.json({
          deviceId: '55555555-5555-4555-8555-555555555555',
          visit: '55555555-5555-4555-8555-555555555555',
        });
      return handler(call);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderDialog() {
  const onClose = vi.fn();
  const view = render(
    <MemoryRouter initialEntries={['/curso/en']}>
      <SessionProvider>
        <Routes>
          <Route
            path="/curso/en"
            element={
              <QuestionsDialog lessonId="lesson-1" lessonTitle="Oi e tchau" onClose={onClose} />
            }
          />
          <Route path="/entrar" element={<p>Pagina de entrar</p>} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
  return { onClose, ...view };
}

describe('dúvidas da lição', () => {
  it('lista, mostra que quem ajuda ganha XP e busca mais com Ver mais', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET') {
        if (call.query === `?before=${Q1}`)
          return Response.json({
            questions: [makeQuestion(Q2, { text: 'E boa noite?' })],
            more: false,
          });
        return Response.json({ questions: [makeQuestion(Q1)], more: true });
      }
      return new Response(null, { status: 204 });
    };
    renderDialog();
    expect(await screen.findByText('Como se diz bom dia?')).toBeTruthy();
    expect(screen.getByText('Quem responde e ajuda ganha XP.')).toBeTruthy();
    expect(screen.getAllByText('Luna-Flui').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Sua dúvida')).toBeTruthy();
    expect(screen.getByText('Não escreva telefone, e-mail nem links')).toBeTruthy();
    expect(screen.getByText('0/600')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver mais' }));
    expect(await screen.findByText('E boa noite?')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver mais' })).toBeNull();
    expect(
      calls.some(
        (call) => call.path === '/lessons/lesson-1/questions' && call.query === `?before=${Q1}`,
      ),
    ).toBe(true);
  });

  it('pergunta com contador, preserva o texto em POST_REFUSED e reenvia com o mesmo id', async () => {
    let posts = 0;
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [], more: false });
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'POST') {
        posts += 1;
        if (posts === 1) return failure('POST_REFUSED', 'Não pode escrever contato.', 400);
        const body = call.body as { id: string; text: string };
        return Response.json(makeQuestion(body.id, { text: body.text, mine: true }));
      }
      return new Response(null, { status: 204 });
    };
    renderDialog();
    expect(
      await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.'),
    ).toBeTruthy();
    const box = screen.getByLabelText('Sua dúvida') as HTMLTextAreaElement;
    const text = 'Meu e-mail é ana@example.com';
    fireEvent.change(box, { target: { value: text } });
    expect(screen.getByText(`${text.length}/600`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    expect(await screen.findByText('Não pode escrever contato.')).toBeTruthy();
    expect(box.value).toBe(text);
    const asks = calls.filter(
      (call) => call.path === '/lessons/lesson-1/questions' && call.method === 'POST',
    );
    expect(asks).toHaveLength(1);
    expect(asks[0]!.headers.get('x-fluengo-expected-user')).toBe('u1');
    expect(asks[0]!.body).toEqual({ id: expect.any(String), text });
    const id = asks[0]!.body!.id;
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    expect(await screen.findByText('Dúvida publicada.')).toBeTruthy();
    expect(box.value).toBe('');
    const sent = calls.filter(
      (call) => call.path === '/lessons/lesson-1/questions' && call.method === 'POST',
    );
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body!.id).toBe(id);
    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  });

  it('COMMUNITY_REQUIRED abre o convite e aceita mantendo o país que já existe', async () => {
    const profile: ProfileResponse = {
      ...person(),
      country: 'CO',
      community: false,
      helped: 0,
      nextHelpXp: 5,
    };
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [], more: false });
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'POST')
        return failure(
          'COMMUNITY_REQUIRED',
          'Aceite participar da comunidade para continuar.',
          409,
        );
      if (call.path === '/profile' && call.method === 'GET') return Response.json(profile);
      if (call.path === '/profile' && call.method === 'PUT')
        return Response.json({ ...profile, community: true });
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.');
    const box = screen.getByLabelText('Sua dúvida') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Qual é a diferença entre good e well?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    const invite = await screen.findByRole('dialog', { name: 'Participar da comunidade' });
    for (const part of ['ID público', 'nome do Flui', 'país', 'selos'])
      expect(invite.textContent).toContain(part);
    expect(box.value).toBe('Qual é a diferença entre good e well?');
    fireEvent.click(within(invite).getByRole('button', { name: 'Aceitar e participar' }));
    expect(
      await screen.findByText('Agora você participa da comunidade. Envie de novo.'),
    ).toBeTruthy();
    expect(box.value).toBe('Qual é a diferença entre good e well?');
    const put = calls.find((call) => call.path === '/profile' && call.method === 'PUT');
    expect(put).toBeTruthy();
    expect(put!.headers.get('x-fluengo-expected-user')).toBe('u1');
    expect(put!.body).toEqual({ country: 'CO', community: true });
  });

  it('UNAUTHENTICATED leva para a tela de entrar', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [], more: false });
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'POST')
        return failure('UNAUTHENTICATED', 'Entre na sua conta para continuar.', 401);
      return new Response(null, { status: 204 });
    };
    const { onClose } = renderDialog();
    await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.');
    fireEvent.change(screen.getByLabelText('Sua dúvida'), {
      target: { value: 'Como responder esta lição?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    expect(await screen.findByText('Pagina de entrar')).toBeTruthy();
    expect(onClose).toHaveBeenCalled();
  });

  it('Me ajudou só aparece para quem perguntou, em resposta de outra pessoa, e vira Ajudou', async () => {
    const other = makeAnswer(A1);
    const mine = makeAnswer(A2, { mine: true, text: 'Minha resposta.' });
    const question = makeQuestion(Q1, { mine: true, answers: [other, mine] });
    const another = makeQuestion(Q2, {
      text: 'E boa noite?',
      answers: [makeAnswer('66666666-6666-4666-8666-666666666666')],
    });
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [question, another], more: false });
      if (call.path === `/answers/${A1}/helped` && call.method === 'POST')
        return Response.json({ answer: { ...other, helped: true } });
      return new Response(null, { status: 204 });
    };
    renderDialog();
    expect(await screen.findByText('Como se diz bom dia?')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Me ajudou' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Me ajudou' }));
    expect(await screen.findByText('Ajudou')).toBeTruthy();
    expect(await screen.findByText('Ajudou! Obrigado.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Me ajudou' })).toBeNull();
    const helped = calls.find((call) => call.path === `/answers/${A1}/helped`);
    expect(helped?.headers.get('x-fluengo-expected-user')).toBe('u1');
  });

  it('responder envia a resposta com o mesmo contrato e mostra na lista', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [makeQuestion(Q1)], more: false });
      if (call.path === `/questions/${Q1}/answers` && call.method === 'POST') {
        const body = call.body as { id: string; text: string };
        return Response.json(makeAnswer(body.id, { text: body.text, mine: true }));
      }
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Como se diz bom dia?');
    expect(screen.getByText('Ainda não há respostas.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
    const box = screen.getByLabelText('Sua resposta') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'A gente diz good morning.' } });
    expect(screen.getByText('25/600')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    expect(await screen.findByText('Resposta publicada.')).toBeTruthy();
    expect(screen.getByText('A gente diz good morning.')).toBeTruthy();
    expect(screen.getByText('1 resposta')).toBeTruthy();
    const reply = calls.find((call) => call.path === `/questions/${Q1}/answers`);
    expect(reply?.headers.get('x-fluengo-expected-user')).toBe('u1');
    expect(reply?.body).toMatchObject({ text: 'A gente diz good morning.' });
  });

  it('apaga a própria dúvida só depois de confirmar', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [makeQuestion(Q1, { mine: true })], more: false });
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Como se diz bom dia?');
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    expect(screen.getByText('Apagar esta dúvida? Não dá para desfazer.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText('Apagar esta dúvida? Não dá para desfazer.')).toBeNull();
    expect(calls.some((call) => call.path === `/posts/${Q1}`)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByText('Dúvida apagada.')).toBeTruthy();
    expect(screen.queryByText('Como se diz bom dia?')).toBeNull();
    const removed = calls.find((call) => call.path === `/posts/${Q1}`);
    expect(removed?.method).toBe('DELETE');
    expect(removed?.headers.get('x-fluengo-expected-user')).toBe('u1');
  });

  it('denuncia uma mensagem com motivo', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [makeQuestion(Q1)], more: false });
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Como se diz bom dia?');
    fireEvent.click(screen.getByRole('button', { name: 'Denunciar' }));
    expect(screen.getByText('Motivo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar denúncia' }));
    expect(screen.getByText('Escolha um motivo.')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Spam'));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar denúncia' }));
    expect(await screen.findByText('Denúncia enviada. Obrigado por avisar.')).toBeTruthy();
    const report = calls.find((call) => call.path === `/posts/${Q1}/reports`);
    expect(report?.method).toBe('POST');
    expect(report?.headers.get('x-fluengo-expected-user')).toBe('u1');
    expect(report?.body).toEqual({ reason: 'spam' });
  });

  it('mostra erro ao carregar e deixa tentar de novo', async () => {
    let broken = true;
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET') {
        if (broken) return failure('INTERNAL_ERROR', 'falhou', 500);
        return Response.json({ questions: [makeQuestion(Q1)], more: false });
      }
      return new Response(null, { status: 204 });
    };
    renderDialog();
    expect(await screen.findByText('Não foi possível carregar as dúvidas agora.')).toBeTruthy();
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Como se diz bom dia?')).toBeTruthy();
  });
});
