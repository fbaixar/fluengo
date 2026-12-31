// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '../data/session.tsx';
import type { Source } from '../data/source.ts';
import { LessonPlayer } from '../lesson/LessonPlayer.tsx';
import { testGuest } from '../testing/guest.ts';
import { courseDetail, makeLesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { ReportErrorButton } from './ReportError.tsx';

interface Call {
  url: string;
  method: string;
  body: Record<string, unknown> | undefined;
  headers: Headers;
}

let calls: Call[];
let failures = 0;
let handler:
  ((input: RequestInfo | URL, init?: RequestInit) => Promise<Response> | Response) | undefined;

beforeEach(() => {
  calls = [];
  failures = 0;
  handler = undefined;
  localStorage.clear();
  localStorage.setItem('fluengo.language', 'pt-BR');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const body = init?.body
        ? (JSON.parse(String(init.body)) as Record<string, unknown>)
        : undefined;
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        body,
        headers: new Headers(init?.headers),
      });
      if (handler) return handler(input, init);
      if (failures > 0) {
        failures -= 1;
        return Response.json(
          { error: { code: 'INTERNAL_ERROR', message: 'falhou' } },
          { status: 500 },
        );
      }
      return new Response(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const lessonId = 'en-pre-a1-u01-l01';

function open() {
  const trigger = screen.getByRole('button', { name: 'Avisar um erro' });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, dialog: screen.getByRole('dialog', { name: 'Avisar um erro nesta lição' }) };
}

function renderButton(stepId = 'passo-1') {
  return render(
    <MemoryRouter>
      <ReportErrorButton course="en" lessonId={lessonId} lessonVersion={version} stepId={stepId} />
    </MemoryRouter>,
  );
}

describe('aviso de erro', () => {
  it('abre um diálogo com os tipos, prende o foco e devolve ao botão', () => {
    renderButton();
    const { trigger, dialog } = open();
    expect(dialog.tagName).toBe('DIALOG');
    const radios = within(dialog).getAllByRole('radio');
    expect(radios.map((radio) => radio.closest('label')?.textContent?.trim())).toEqual([
      'Resposta certa não aceita',
      'Tradução',
      'Áudio',
      'Texto',
      'Outro',
    ]);
    expect(dialog.contains(document.activeElement)).toBe(true);
    const submit = within(dialog).getByRole('button', { name: 'Enviar aviso' });
    submit.focus();
    fireEvent.keyDown(submit, { key: 'Tab' });
    expect(document.activeElement).toBe(radios[0]);
    fireEvent.keyDown(radios[0]!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(submit);
    fireEvent.keyDown(submit, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('envia curso, lição, versão, passo, tipo e observação sem conta e agradece', async () => {
    renderButton();
    const { dialog } = open();
    fireEvent.click(within(dialog).getByLabelText('Tradução'));
    fireEvent.change(within(dialog).getByLabelText('Observação (opcional)'), {
      target: { value: '  A tradução está trocada.  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(dialog).findByText('Obrigado! Recebemos seu aviso.')).toBeTruthy();
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toBe('/api/error-reports');
    expect(call.method).toBe('POST');
    expect(call.headers.get('x-fluengo-expected-user')).toBe('guest');
    expect(call.body).toMatchObject({
      course: 'en',
      lessonId,
      lessonVersion: version,
      stepId: 'passo-1',
      kind: 'translation',
      note: 'A tradução está trocada.',
    });
    expect(call.body?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('em falha guarda o texto e reenvia com o mesmo id', async () => {
    failures = 1;
    renderButton();
    const { dialog } = open();
    const note = within(dialog).getByLabelText('Observação (opcional)') as HTMLTextAreaElement;
    fireEvent.change(note, { target: { value: 'O áudio não toca.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(note.value).toBe('O áudio não toca.');
    expect(calls).toHaveLength(1);
    const firstId = calls[0]!.body?.id;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(dialog).findByText('Obrigado! Recebemos seu aviso.')).toBeTruthy();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.body?.id).toBe(firstId);
    expect(calls[1]!.body?.note).toBe('O áudio não toca.');
  });

  it('muda o id quando o tipo ou a observação muda depois de uma falha', async () => {
    failures = 2;
    renderButton();
    const { dialog } = open();
    const note = within(dialog).getByLabelText('Observação (opcional)');
    fireEvent.change(note, { target: { value: 'primeira' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    await within(dialog).findByRole('alert');
    const firstId = calls[0]!.body?.id;

    fireEvent.change(note, { target: { value: 'segunda' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    await waitFor(() => {
      expect(calls).toHaveLength(2);
      expect(
        (within(dialog).getByRole('button', { name: 'Enviar aviso' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });
    const secondId = calls[1]!.body?.id;
    expect(secondId).not.toBe(firstId);
    expect(calls[1]!.body?.note).toBe('segunda');

    fireEvent.click(within(dialog).getByLabelText('Tradução'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(dialog).findByText('Obrigado! Recebemos seu aviso.')).toBeTruthy();
    expect(calls[2]!.body?.id).not.toBe(secondId);
    expect(calls[2]!.body?.id).not.toBe(firstId);
    expect(calls[2]!.body?.kind).toBe('translation');
    expect(calls[2]!.body?.note).toBe('segunda');
  });

  it('trava tipo e observação enquanto envia', async () => {
    let finish!: (response: Response) => void;
    handler = () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      });
    renderButton();
    const { dialog } = open();
    const radios = within(dialog).getAllByRole('radio') as HTMLInputElement[];
    const note = within(dialog).getByLabelText('Observação (opcional)') as HTMLTextAreaElement;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    await waitFor(() =>
      expect(radios.every((radio) => radio.disabled) && note.disabled).toBe(true),
    );
    await act(async () => {
      finish(new Response(null, { status: 204 }));
    });
    expect(await within(dialog).findByText('Obrigado! Recebemos seu aviso.')).toBeTruthy();
  });

  it.each([
    ['UNAUTHENTICATED', 401],
    ['ACCOUNT_CHANGED', 409],
  ] as const)('com %s reenvia uma vez como visitante com o mesmo id', async (code, status) => {
    localStorage.setItem('fluengo.user', 'conta-antiga');
    let reports = 0;
    handler = (input) => {
      if (!String(input).endsWith('/api/error-reports')) return new Response(null, { status: 204 });
      reports += 1;
      if (reports === 1) return Response.json({ error: { code, message: 'x' } }, { status });
      return new Response(null, { status: 204 });
    };
    render(
      <MemoryRouter>
        <SessionProvider>
          <ReportErrorButton
            course="en"
            lessonId={lessonId}
            lessonVersion={version}
            stepId="passo-1"
          />
        </SessionProvider>
      </MemoryRouter>,
    );
    const { dialog } = open();
    fireEvent.change(within(dialog).getByLabelText('Observação (opcional)'), {
      target: { value: 'Sem conta também.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(dialog).findByText('Obrigado! Recebemos seu aviso.')).toBeTruthy();
    const sent = calls.filter((call) => call.url.endsWith('/api/error-reports'));
    expect(sent).toHaveLength(2);
    expect(sent[0]!.headers.get('x-fluengo-expected-user')).toBe('conta-antiga');
    expect(sent[1]!.headers.get('x-fluengo-expected-user')).toBe('guest');
    expect(sent[1]!.body?.id).toBe(sent[0]!.body?.id);
    expect(sent[1]!.body?.note).toBe('Sem conta também.');
  });

  it('não reenvia de novo se o aviso como visitante também for recusado', async () => {
    handler = (input) =>
      String(input).endsWith('/api/error-reports')
        ? Response.json({ error: { code: 'UNAUTHENTICATED', message: 'x' } }, { status: 401 })
        : new Response(null, { status: 204 });
    renderButton();
    const { dialog } = open();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(calls.filter((call) => call.url.endsWith('/api/error-reports'))).toHaveLength(2);
  });

  it('o aviso no fim da lição não leva passo', async () => {
    const store = testGuest(memoryStorage());
    const record: Pick<Source, 'recordAnswer' | 'completeLesson' | 'lessons'> = {
      lessons: store.lessons(null),
      recordAnswer: () => {},
      completeLesson: () => ({ saved: true }),
    };
    render(
      <MemoryRouter>
        <LessonPlayer
          lesson={makeLesson('teach')}
          version={version}
          detail={courseDetail}
          store={store}
          record={record}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lição concluída!');
    expect(screen.getByRole('button', { name: 'Dúvidas da lição' })).toBeTruthy();
    const { dialog } = open();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(dialog).findByText('Obrigado! Recebemos seu aviso.')).toBeTruthy();
    // Sem conta, o convite confere a sessao antes: o aviso nao e o primeiro pedido.
    const report = calls.find((call) => call.url.endsWith('/api/error-reports'))!;
    expect(report.body).toEqual(expect.objectContaining({ course: 'en', lessonId }));
    expect(report.body).not.toHaveProperty('stepId');
  });

  it('abrir e enviar o aviso não muda o passo nem o XP da lição', async () => {
    const store = testGuest(memoryStorage());
    const recordAnswer = vi.fn();
    const completeLesson = vi.fn(() => ({ saved: true }));
    const record: Pick<Source, 'recordAnswer' | 'completeLesson' | 'lessons'> = {
      lessons: store.lessons(null),
      recordAnswer,
      completeLesson,
    };
    render(
      <MemoryRouter>
        <LessonPlayer
          lesson={makeLesson('choose')}
          version={version}
          detail={courseDetail}
          store={store}
          record={record}
        />
      </MemoryRouter>,
    );
    const heading = screen.getByRole('heading', { level: 1 }).textContent;
    const progress = screen.getByRole('progressbar').getAttribute('value');
    const { dialog } = open();
    fireEvent.change(within(dialog).getByLabelText('Observação (opcional)'), {
      target: { value: 'Nenhuma alternativa certa.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar aviso' }));
    expect(await within(dialog).findByText('Obrigado! Recebemos seu aviso.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(heading);
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe(progress);
    expect(recordAnswer).not.toHaveBeenCalled();
    expect(completeLesson).not.toHaveBeenCalled();
    expect(store.syncBatches()).toEqual([]);
  });
});
