// @vitest-environment jsdom
// A entrada em Praticar e a tela da chamada, sem voz nem reconhecimento (como num navegador sem eles).
import type { CourseId } from '@fluengo/contracts';
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { makeDetail } from '../progress/testing.ts';
import { guestStore } from '../storage/guest.ts';

configure({ asyncUtilTimeout: 5000 });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const turn = {
  reply: { text: 'Nice! And you?', translation: 'Legal! E você?' },
  suggestion: { text: 'Me too.', translation: 'Eu também.' },
  turnsLeft: 19,
};
const summary = {
  corrections: [{ said: 'I has a dog', better: 'I have a dog', why: 'Com I, have.' }],
  words: [{ word: 'dog', translation: 'cachorro' }],
};
let enabled = true;
const fetched = vi.fn(async (url: string) => {
  const course = /\/courses\/([^/?]+)$/.exec(url)?.[1];
  if (course) return json(makeDetail(course as CourseId));
  if (url.endsWith('/conversation/status')) {
    return json({ enabled, maxTurns: 20, maxSeconds: 300 });
  }
  if (url.endsWith('/session')) {
    return json({ user: { id: 'u1', email: 'ana@example.com', role: 'user' } });
  }
  if (url.endsWith('/conversation/turns')) return json(turn);
  if (url.endsWith('/conversation/summary')) return json(summary);
  return json({}, 401);
});
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  enabled = true;
  localStorage.clear();
  guestStore.setCourse('en');
  localStorage.setItem('fluengo.language', 'pt-BR');
  // A conversa pede conta.
  localStorage.setItem('fluengo.user', 'u1');
  vi.stubGlobal('fetch', fetched);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetched.mockClear();
});

describe('entrada em Praticar', () => {
  it('só aparece quando o servidor diz que está ligado, marcada como teste', async () => {
    open('/praticar');
    const link = await screen.findByRole('link', { name: /Conversar com o Flui/ });
    expect(link.getAttribute('href')).toBe('/conversa');
    expect(link.textContent).toContain('Teste');
  });

  it('não aparece quando está desligado', async () => {
    enabled = false;
    open('/praticar');
    await screen.findByRole('link', { name: /Revisão do dia/ });
    await waitFor(() => expect(fetched).toHaveBeenCalled());
    expect(screen.queryByRole('link', { name: /Conversar/ })).toBeNull();
  });
});

describe('tela da chamada', () => {
  it('avisa antes de ligar, conversa digitando, ajuda, encerra e resume', async () => {
    open('/conversa');
    expect(await screen.findByText(/pode usá-lo para melhorar/)).toBeTruthy();
    expect(screen.getByText(/dados pessoais/)).toBeTruthy();
    expect(
      screen.getByText(/autoriza o envio do texto da conversa.*nos Estados Unidos.*gerar o resumo/),
    ).toBeTruthy();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole('button', { name: 'Autorizar e ligar' }));
    expect(screen.getByText(/Hi! I’m Flui/)).toBeTruthy();
    await vi.advanceTimersByTimeAsync(8000);
    const face = () => document.querySelector('.call-flui img')!.getAttribute('src');
    expect(face()).not.toContain('lendo');

    fireEvent.change(screen.getByLabelText('Sua resposta'), { target: { value: 'I has a dog' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('Nice! And you?')).toBeTruthy();
    expect(screen.queryByText('Me too.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Me ajuda' }));
    expect(screen.getByText('Me too.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tradução' }));
    expect(screen.getByText('Legal! E você?')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    expect(await screen.findByText('I have a dog')).toBeTruthy();
    expect(screen.getByText('cachorro')).toBeTruthy();
  });

  const summaries = () =>
    fetched.mock.calls.filter(([url]) => url.endsWith('/conversation/summary')).length;

  /** Liga, fala uma frase digitando e encerra. */
  async function talkAndHangUp() {
    fireEvent.click(await screen.findByRole('button', { name: 'Autorizar e ligar' }));
    await vi.advanceTimersByTimeAsync(8000);
    fireEvent.change(screen.getByLabelText('Sua resposta'), { target: { value: 'I has a dog' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await screen.findByText('Nice! And you?');
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
  }

  it('sob StrictMode, que remonta os efeitos, pede o resumo uma vez só', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/conversa']}>
          <App />
        </MemoryRouter>
      </StrictMode>,
    );
    await talkAndHangUp();
    expect(await screen.findByText('I have a dog')).toBeTruthy();
    expect(summaries()).toBe(1);
  });

  it('ligar de novo sem internet avisa e não abre voz nem microfone', async () => {
    let mics = 0;
    vi.stubGlobal(
      'webkitSpeechRecognition',
      class {
        start() {
          mics++;
        }
        abort() {}
      },
    );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open('/conversa');
    fireEvent.click(await screen.findByRole('button', { name: 'Autorizar e ligar' }));
    await vi.advanceTimersByTimeAsync(8000);
    expect(mics).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    // Sem o evento `offline`: a rede é conferida no toque.
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Ligar de novo' }));
    await vi.advanceTimersByTimeAsync(8000);
    expect(screen.queryByRole('button', { name: 'Autorizar e ligar' })).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Sem internet');
    expect(screen.queryByRole('button', { name: 'Encerrar' })).toBeNull();
    expect(mics).toBe(1);
    online.mockRestore();
  });

  it('ligar de novo volta ao aviso, e o toque duplo não autoriza', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open('/conversa');
    await talkAndHangUp();
    fireEvent.click(screen.getByRole('button', { name: 'Ligar de novo' }));
    expect(screen.getByText(/você autoriza o envio/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Autorizar e ligar' }));
    expect(screen.queryByRole('button', { name: 'Encerrar' })).toBeNull();
    await vi.advanceTimersByTimeAsync(1000);
    fireEvent.click(screen.getByRole('button', { name: 'Autorizar e ligar' }));
    await vi.advanceTimersByTimeAsync(1000);
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    expect(screen.getByRole('button', { name: 'Ligar de novo' })).toBeTruthy();
  });

  it('sem internet avisa antes de ligar e libera quando a rede volta', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    open('/conversa');
    expect(await screen.findByText(/Sem internet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Autorizar e ligar' })).toBeNull();
    online.mockReturnValue(true);
    fireEvent(window, new Event('online'));
    expect(await screen.findByRole('button', { name: 'Autorizar e ligar' })).toBeTruthy();
    online.mockRestore();
  });

  it('desligada, diz que não está disponível e não mostra o botão', async () => {
    enabled = false;
    open('/conversa');
    expect(await screen.findByText(/não está disponível/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Autorizar e ligar' })).toBeNull();
  });
});

describe('curso e público', () => {
  const as = (course: CourseId, language: string) => {
    guestStore.setCourse(course);
    localStorage.setItem('fluengo.language', language);
  };
  const recognition = () => {
    const mics: { lang: string; onerror?: (event: { error: string }) => void }[] = [];
    vi.stubGlobal(
      'webkitSpeechRecognition',
      class {
        lang = '';
        start() {
          mics.push(this);
        }
        abort() {}
      },
    );
    return mics;
  };

  it.each([
    ['en-es', 'en-US', /Hi! I’m Flui/, /¡Hola! Soy Flui/, /te escucho/],
    ['pt-BR', 'pt-BR', /Oi! Eu sou o Flui/, /¡Hola! Soy Flui/, /te escucho/],
  ] as const)(
    '%s: saudação, ajuda no silêncio e reconhecimento seguem o curso',
    async (course, lang, hello, translation, nudge) => {
      as(course, 'es-CO');
      const mics = recognition();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      open('/conversa');
      fireEvent.click(await screen.findByRole('button', { name: 'Autorizar y llamar' }));
      expect(screen.getByText(hello)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Traducción' }));
      expect(screen.getByText(translation)).toBeTruthy();
      await vi.advanceTimersByTimeAsync(8000);
      expect(mics[0]!.lang).toBe(lang);
      act(() => mics[0]!.onerror!({ error: 'no-speech' }));
      await vi.advanceTimersByTimeAsync(400);
      expect(screen.getByText(nudge)).toBeTruthy();
    },
  );

  it('entrada e aviso da chamada aparecem em espanhol', async () => {
    as('en-es', 'es-CO');
    open('/praticar');
    const link = await screen.findByRole('link', { name: /Conversar con Flui/ });
    expect(link.textContent).toContain('Prueba');
    expect(link.textContent).toContain('Una llamada de voz');
    cleanup();
    open('/conversa');
    expect(await screen.findByText('Antes de llamar')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Autorizar y llamar' })).toBeTruthy();
    expect(screen.getByText(/puede usarlo para mejorar/)).toBeTruthy();
  });

  it('curso de outro público mostra o aviso, sem microfone nem pedido à conversa', async () => {
    as('en-es', 'pt-BR');
    // O aviso de público vem antes do convite para criar conta.
    localStorage.removeItem('fluengo.user');
    const mics = recognition();
    open('/conversa');
    expect(await screen.findByText('Este curso é para quem fala espanhol')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Autorizar e ligar' })).toBeNull();
    expect(fetched.mock.calls.filter(([url]) => url.includes('/conversation/'))).toEqual([]);
    expect(mics).toHaveLength(0);
  });
});
