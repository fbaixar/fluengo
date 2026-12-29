// @vitest-environment jsdom
import type { AnswerPost, Person, ProfileResponse, QuestionPost } from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

let calls: Call[];
let handler: Handler;

beforeEach(() => {
  calls = [];
  handler = () => new Response(null, { status: 204 });
  localStorage.clear();
  sessionStorage.clear();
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
        return Response.json({
          user: {
            id: localStorage.getItem('fluengo.user') ?? 'u1',
            email: 'voce@example.com',
            role: 'user',
          },
        });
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

function renderDialog({
  lessonId = 'lesson-1',
  lessonTitle = 'Oi e tchau',
}: { lessonId?: string; lessonTitle?: string } = {}) {
  const onClose = vi.fn();
  const view = render(
    <MemoryRouter initialEntries={['/curso/en']}>
      <SessionProvider>
        <Routes>
          <Route
            path="/curso/en"
            element={
              <QuestionsDialog lessonId={lessonId} lessonTitle={lessonTitle} onClose={onClose} />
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
    expect(screen.getByText('Quem responde e ajuda pode ganhar XP.')).toBeTruthy();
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
    const { onClose, unmount } = renderDialog();
    await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.');
    fireEvent.change(screen.getByLabelText('Sua dúvida'), {
      target: { value: 'Como responder esta lição?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    expect(await screen.findByText('Pagina de entrar')).toBeTruthy();
    expect(onClose).toHaveBeenCalled();
    unmount();
    renderDialog();
    expect(((await screen.findByLabelText('Sua dúvida')) as HTMLTextAreaElement).value).toBe(
      'Como responder esta lição?',
    );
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

  it('UNAUTHENTICATED ao carregar mostra o convite para entrar no lugar do formulário e da falha', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return failure('UNAUTHENTICATED', 'Entre na sua conta para continuar.', 401);
      return new Response(null, { status: 204 });
    };
    const { onClose } = renderDialog();
    expect(await screen.findByText('Entre para ver as dúvidas')).toBeTruthy();
    expect(
      screen.getByText(
        'As dúvidas são para quem tem conta no Fluengo. Entre ou crie uma conta para ler e perguntar.',
      ),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Sua dúvida')).toBeNull();
    expect(screen.queryByText('Não foi possível carregar as dúvidas agora.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Pagina de entrar')).toBeTruthy();
    expect(onClose).toHaveBeenCalled();
  });

  it('trava a dúvida durante o envio, não apaga o texto novo e limpa o rascunho ao publicar', async () => {
    const pending = deferred<Response>();
    handler = (call) => {
      if (call.path.endsWith('/questions') && call.method === 'GET')
        return Response.json({ questions: [], more: false });
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'POST')
        return pending.promise;
      return new Response(null, { status: 204 });
    };
    const first = renderDialog();
    await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.');
    const box = screen.getByLabelText('Sua dúvida') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Primeira dúvida' } });
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    expect(screen.getByRole('button', { name: 'Enviando…' })).toBeTruthy();
    expect(box.disabled).toBe(true);
    await act(async () => {
      pending.resolve(Response.json(makeQuestion(Q1, { text: 'Primeira dúvida', mine: true })));
    });
    expect(await screen.findByText('Dúvida publicada.')).toBeTruthy();
    expect(box.value).toBe('');
    first.unmount();
    renderDialog();
    expect((screen.getByLabelText('Sua dúvida') as HTMLTextAreaElement).value).toBe('');
  });

  it('trava a resposta durante o envio e não apaga o que foi digitado depois', async () => {
    const pending = deferred<Response>();
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [makeQuestion(Q1)], more: false });
      if (call.path === `/questions/${Q1}/answers` && call.method === 'POST')
        return pending.promise;
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Como se diz bom dia?');
    fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
    const box = screen.getByLabelText('Sua resposta') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Minha resposta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    expect(screen.getByRole('button', { name: 'Enviando…' })).toBeTruthy();
    expect(box.disabled).toBe(true);
    await act(async () => {
      pending.resolve(Response.json(makeAnswer(A1, { text: 'Minha resposta', mine: true })));
    });
    expect(await screen.findByText('Resposta publicada.')).toBeTruthy();
    expect(screen.queryByLabelText('Sua resposta')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
    expect((screen.getByLabelText('Sua resposta') as HTMLTextAreaElement).value).toBe('');
  });

  it('guarda o rascunho da dúvida por lição e por conta e restaura ao reabrir', async () => {
    handler = (call) => {
      if (call.path.endsWith('/questions') && call.method === 'GET')
        return Response.json({ questions: [], more: false });
      return new Response(null, { status: 204 });
    };
    const first = renderDialog();
    await screen.findByText('Ainda não há dúvidas desta lição. Faça a primeira pergunta.');
    fireEvent.change(screen.getByLabelText('Sua dúvida'), {
      target: { value: 'Rascunho da lição um' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    first.unmount();
    const otherLesson = renderDialog({ lessonId: 'lesson-2' });
    expect(((await screen.findByLabelText('Sua dúvida')) as HTMLTextAreaElement).value).toBe('');
    otherLesson.unmount();
    const reopened = renderDialog();
    expect(((await screen.findByLabelText('Sua dúvida')) as HTMLTextAreaElement).value).toBe(
      'Rascunho da lição um',
    );
    reopened.unmount();
    localStorage.setItem('fluengo.user', 'u2');
    renderDialog();
    expect(((await screen.findByLabelText('Sua dúvida')) as HTMLTextAreaElement).value).toBe('');
  });

  it('guarda o rascunho de cada resposta por dúvida, sobrevive ao Esc e limpa ao enviar', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({
          questions: [makeQuestion(Q1), makeQuestion(Q2, { text: 'E boa noite?' })],
          more: false,
        });
      if (call.path === `/questions/${Q1}/answers` && call.method === 'POST') {
        const body = call.body as { id: string; text: string };
        return Response.json(makeAnswer(body.id, { text: body.text, mine: true }));
      }
      return new Response(null, { status: 204 });
    };
    const cardOf = (text: string) => screen.getByText(text).closest('li') as HTMLElement;
    const first = renderDialog();
    await screen.findByText('Como se diz bom dia?');
    fireEvent.click(
      within(cardOf('Como se diz bom dia?')).getByRole('button', { name: 'Responder' }),
    );
    fireEvent.change(screen.getByLabelText('Sua resposta'), {
      target: { value: 'Resposta guardada' },
    });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    first.unmount();
    const second = renderDialog();
    await screen.findByText('Como se diz bom dia?');
    fireEvent.click(within(cardOf('E boa noite?')).getByRole('button', { name: 'Responder' }));
    expect((screen.getByLabelText('Sua resposta') as HTMLTextAreaElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(
      within(cardOf('Como se diz bom dia?')).getByRole('button', { name: 'Responder' }),
    );
    expect((screen.getByLabelText('Sua resposta') as HTMLTextAreaElement).value).toBe(
      'Resposta guardada',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    expect(await screen.findByText('Resposta publicada.')).toBeTruthy();
    second.unmount();
    const third = renderDialog();
    await screen.findByText('Como se diz bom dia?');
    fireEvent.click(
      within(cardOf('Como se diz bom dia?')).getByRole('button', { name: 'Responder' }),
    );
    expect((screen.getByLabelText('Sua resposta') as HTMLTextAreaElement).value).toBe('');
    third.unmount();
  });

  it('marcar duas respostas como úteis em sequência mantém as duas', async () => {
    const firstHelp = deferred<Response>();
    const secondHelp = deferred<Response>();
    const other1 = makeAnswer(A1);
    const other2 = makeAnswer(A2, { text: 'Good evening!' });
    const question = makeQuestion(Q1, { mine: true, answers: [other1, other2] });
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [question], more: false });
      if (call.path === `/answers/${A1}/helped`) return firstHelp.promise;
      if (call.path === `/answers/${A2}/helped`) return secondHelp.promise;
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Como se diz bom dia?');
    const buttons = screen.getAllByRole('button', { name: 'Me ajudou' });
    fireEvent.click(buttons[0]!);
    fireEvent.click(buttons[1]!);
    await waitFor(() =>
      expect(calls.filter((call) => call.path.endsWith('/helped'))).toHaveLength(2),
    );
    await act(async () => {
      firstHelp.resolve(Response.json({ answer: { ...other1, helped: true } }));
    });
    await act(async () => {
      secondHelp.resolve(Response.json({ answer: { ...other2, helped: true } }));
    });
    await waitFor(() => expect(screen.getAllByText('Ajudou')).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Me ajudou' })).toBeNull();
  });

  it('apagar uma resposta enquanto outra é marcada não traz a apagada de volta', async () => {
    const pendingHelp = deferred<Response>();
    const deleted = makeAnswer(A1, { mine: true, text: 'Será apagada.' });
    const helped = makeAnswer(A2, { text: 'Continua aqui.' });
    const question = makeQuestion(Q1, { mine: true, answers: [deleted, helped] });
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [question], more: false });
      if (call.path === `/answers/${A2}/helped`) return pendingHelp.promise;
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Como se diz bom dia?');
    fireEvent.click(screen.getByRole('button', { name: 'Me ajudou' }));
    const card = screen.getByText('Será apagada.').closest('li') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: 'Apagar' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByText('Resposta apagada.')).toBeTruthy();
    expect(screen.queryByText('Será apagada.')).toBeNull();
    await act(async () => {
      pendingHelp.resolve(Response.json({ answer: { ...helped, helped: true } }));
    });
    expect(await screen.findByText('Ajudou')).toBeTruthy();
    expect(screen.queryByText('Será apagada.')).toBeNull();
  });

  it('Responder leva o foco ao campo e cancelar devolve o foco ao botão', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [makeQuestion(Q1)], more: false });
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Como se diz bom dia?');
    const open = screen.getByRole('button', { name: 'Responder' });
    open.focus();
    fireEvent.click(open);
    const box = screen.getByLabelText('Sua resposta');
    await waitFor(() => expect(document.activeElement).toBe(box));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Responder' })),
    );
  });

  it('Denunciar leva o foco ao primeiro motivo e cancelar devolve o foco ao botão', async () => {
    handler = (call) => {
      if (call.path === '/lessons/lesson-1/questions' && call.method === 'GET')
        return Response.json({ questions: [makeQuestion(Q1)], more: false });
      return new Response(null, { status: 204 });
    };
    renderDialog();
    await screen.findByText('Como se diz bom dia?');
    const open = screen.getByRole('button', { name: 'Denunciar' });
    open.focus();
    fireEvent.click(open);
    const firstReason = screen.getByLabelText('Ofensiva');
    await waitFor(() => expect(document.activeElement).toBe(firstReason));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Denunciar' })),
    );
  });

  it('fechar durante o envio e reabrir reenvia com o mesmo id', async () => {
    const pending = deferred<Response>();
    let posts = 0;
    handler = (call) => {
      if (call.method === 'GET') return Response.json({ questions: [], more: false });
      posts += 1;
      if (posts === 1) return pending.promise;
      const body = call.body as { id: string; text: string };
      return Response.json(makeQuestion(body.id, { text: body.text, mine: true }));
    };
    const first = renderDialog();
    fireEvent.change(screen.getByLabelText('Sua dúvida'), { target: { value: 'Uma dúvida só' } });
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    first.unmount();
    renderDialog();
    expect((screen.getByLabelText('Sua dúvida') as HTMLTextAreaElement).value).toBe(
      'Uma dúvida só',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    expect(await screen.findByText('Dúvida publicada.')).toBeTruthy();
    const ids = calls.filter((call) => call.method === 'POST' && call.path.endsWith('/questions'));
    expect(ids).toHaveLength(2);
    expect(ids[1]!.body!.id).toBe(ids[0]!.body!.id);
  });

  it('mudar e desfazer a mudança depois de uma falha mantém o id', async () => {
    let posts = 0;
    handler = (call) => {
      if (call.method === 'GET')
        return Response.json({
          questions: [makeQuestion(Q1, { answers: posts ? [saved()] : [] })],
          more: false,
        });
      posts += 1;
      if (posts === 1) return failure('INTERNAL_ERROR', 'falhou', 500);
      return Response.json(saved());
    };
    const saved = () => {
      const sent = calls.find((call) => call.path === `/questions/${Q1}/answers`)!.body as {
        id: string;
        text: string;
      };
      return makeAnswer(sent.id, { text: sent.text, mine: true });
    };
    const first = renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: 'Responder' }));
    const type = (value: string) =>
      fireEvent.change(screen.getByLabelText('Sua resposta'), { target: { value } });
    type('Good morning');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    type('Good morning!');
    type('Good morning');
    first.unmount();
    // A resposta tinha chegado: ao reabrir ela já está na lista, e reenviar não a repete.
    renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: 'Responder' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    expect(await screen.findByText('Resposta publicada.')).toBeTruthy();
    const ids = calls.filter((call) => call.path === `/questions/${Q1}/answers`);
    expect(ids).toHaveLength(2);
    expect(ids[1]!.body!.id).toBe(ids[0]!.body!.id);
    expect(screen.getAllByText('Good morning')).toHaveLength(1);
  });

  it('confirmação atrasada não apaga o que foi reescrito depois de reabrir', async () => {
    const pending = deferred<Response>();
    handler = (call) =>
      call.method === 'GET'
        ? Response.json({ questions: [], more: false })
        : call.path.endsWith('/questions')
          ? pending.promise
          : new Response(null, { status: 204 });
    const first = renderDialog();
    fireEvent.change(screen.getByLabelText('Sua dúvida'), { target: { value: 'Texto enviado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    first.unmount();
    const second = renderDialog();
    fireEvent.change(screen.getByLabelText('Sua dúvida'), { target: { value: 'Texto novo' } });
    await act(async () => {
      pending.resolve(Response.json(makeQuestion(Q1, { text: 'Texto enviado', mine: true })));
    });
    second.unmount();
    renderDialog();
    expect((screen.getByLabelText('Sua dúvida') as HTMLTextAreaElement).value).toBe('Texto novo');
  });

  it('dúvida publicada antes de a lista chegar continua na tela', async () => {
    const list = deferred<Response>();
    handler = (call) => {
      if (call.method === 'GET') return list.promise;
      const body = call.body as { id: string; text: string };
      return Response.json(makeQuestion(body.id, { text: body.text, mine: true }));
    };
    renderDialog();
    fireEvent.change(screen.getByLabelText('Sua dúvida'), { target: { value: 'Cheguei antes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    expect(await screen.findByText('Dúvida publicada.')).toBeTruthy();
    await act(async () => {
      list.resolve(Response.json({ questions: [makeQuestion(Q1)], more: false }));
    });
    expect(await screen.findByText('Como se diz bom dia?')).toBeTruthy();
    expect(screen.getByText('Cheguei antes')).toBeTruthy();
  });

  it('sessão vencida em Ver mais convida a entrar', async () => {
    handler = (call) =>
      call.query
        ? failure('UNAUTHENTICATED', 'Entre na sua conta para continuar.', 401)
        : Response.json({ questions: [makeQuestion(Q1)], more: true });
    renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: 'Ver mais' }));
    expect(await screen.findByText('Entre para ver as dúvidas')).toBeTruthy();
  });

  it('Apagar leva o foco à confirmação e cancelar devolve o foco ao botão', async () => {
    handler = () => Response.json({ questions: [makeQuestion(Q1, { mine: true })], more: false });
    renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar' }));
    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    await waitFor(() => expect(document.activeElement).toBe(cancel));
    fireEvent.click(cancel);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Apagar' })),
    );
  });
});
