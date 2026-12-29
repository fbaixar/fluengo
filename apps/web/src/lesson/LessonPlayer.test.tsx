// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Source } from '../data/source.ts';
import type { GuestStore } from '../storage/guest.ts';
import { completeLesson, recordAnswer, testGuest } from '../testing/guest.ts';
import { courseDetail, makeLesson, version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { LessonPlayer } from './LessonPlayer.tsx';

type Names = Parameters<typeof makeLesson>;

const Where = () => <span data-testid="where">{useLocation().pathname}</span>;

/** O que a fonte faz com a lição, direto na fila do aparelho. */
const recordOn = (
  store: GuestStore,
): Pick<Source, 'recordAnswer' | 'completeLesson' | 'lessons'> => ({
  lessons: store.lessons(null),
  recordAnswer: (event) => void recordAnswer(store, event),
  completeLesson(lesson) {
    completeLesson(store, lesson);
    return { saved: store.saved() };
  },
});

function setup(names: Names = [], store = testGuest(memoryStorage())) {
  const view = render(
    <MemoryRouter>
      <Where />
      <LessonPlayer
        lesson={makeLesson(...names)}
        version={version}
        detail={courseDetail}
        store={store}
        record={recordOn(store)}
      />
    </MemoryRouter>,
  );
  return { store, ...view };
}
const press = (name: string | RegExp, init?: object) =>
  fireEvent.click(screen.getByRole('button', { name }), init);
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const events = (store: ReturnType<typeof testGuest>) =>
  store.syncBatches().flatMap((batch) => batch.events);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('gravação que falha', () => {
  const warning = /ainda não foi guardado neste aparelho/;
  const promise = /fica guardado/;

  function failing() {
    const storage = memoryStorage();
    /** O que uma página nova encontra no aparelho. */
    const reopen = () => testGuest(storage);
    const { setItem } = storage;
    const broken = { write: true };
    storage.setItem = (name, value) => {
      if (broken.write) throw new Error('QuotaExceededError');
      setItem(name, value);
    };
    return { broken, reopen, store: testGuest(storage) };
  }
  const connection = (onLine: boolean) => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(onLine);
    act(() => void window.dispatchEvent(new Event(onLine ? 'online' : 'offline')));
  };

  it('avisa na hora, com ou sem conexão, sem prometer nada até a gravação voltar', () => {
    const { broken, store } = failing();
    setup(['teach', 'tip', 'dialogue'], store);
    expect(screen.queryByText(warning)).toBeNull();
    press('Continuar');
    expect(screen.getByText(warning)).toBeTruthy();
    connection(false);
    expect(screen.getByText(warning)).toBeTruthy();
    expect(screen.queryByText(promise)).toBeNull();
    broken.write = false;
    press('Continuar');
    expect(screen.queryByText(warning)).toBeNull();
    // Sem conexão, a pausa e a fila de envio cuidam do aviso; a lição não promete nada sozinha.
    expect(screen.queryByText(promise)).toBeNull();
  });

  it('conclusão que não coube no aparelho deixa a última etapa para retomar', () => {
    const { broken, reopen, store } = failing();
    broken.write = false;
    setup(['teach', 'tip'], store);
    press('Continuar');
    broken.write = true;
    press('Continuar');
    expect(heading()).toBe('Lição concluída!');
    cleanup();
    setup(['teach', 'tip'], reopen());
    expect(heading()).toBe('Sorria');
  });

  it('não se contradiz na conclusão sem conexão', () => {
    const { store } = failing();
    setup(['teach'], store);
    connection(false);
    press('Continuar');
    expect(heading()).toBe('Lição concluída!');
    expect(screen.getAllByText(warning)).toHaveLength(1);
    expect(screen.queryByText(promise)).toBeNull();
  });
});

describe('passos sem correção', () => {
  it('mostra expressão, dica e diálogo, um por tela, e anda a barra', () => {
    setup(['teach', 'tip', 'dialogue']);
    expect(screen.getByText('hello')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('0');
    press('Continuar');
    expect(heading()).toBe('Sorria');
    expect(screen.getByText('Cumprimente sorrindo.')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Sorria');
    press('Continuar');
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.getByText('Olá!')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('2');
  });

  it('não pula etapa no segundo toque rápido em Continuar', () => {
    setup(['teach', 'tip', 'dialogue']);
    press('Continuar', { detail: 1 });
    press('Continuar', { detail: 2 });
    press('Continuar', { detail: 1 });
    expect(heading()).toBe('Sorria');
  });
});

describe('exercícios', () => {
  it('dá a pista na primeira falha, explica depois e repete o item no fim', () => {
    const { store } = setup(['choose', 'teach']);
    press(/bye/);
    press('Conferir');
    expect(screen.getByText('Pense no cumprimento.')).toBeTruthy();
    expect(screen.queryByText('É a forma usual.')).toBeNull();
    press('Tentar de novo');
    press(/bye/);
    press('Conferir');
    expect(screen.getByText('É a forma usual.')).toBeTruthy();
    expect(screen.getByText('hello')).toBeTruthy();
    press('Continuar');
    press('Continuar'); // teach
    expect(heading()).toBe('Como se diz olá?');
    expect(screen.getByText('Reforço')).toBeTruthy();
    press(/hello/);
    press('Conferir');
    press('Continuar');
    expect(heading()).toBe('Lição concluída!');
    expect(events(store).map((e) => e.kind)).toEqual([
      'answer',
      'answer',
      'answer',
      'lessonCompleted',
    ]);
  });

  it('pede uma resposta antes de conferir', () => {
    const { store } = setup(['choose']);
    press('Conferir');
    expect(screen.getByRole('status').textContent).toContain('Escolha');
    expect(events(store)).toEqual([]);
  });

  it('ouvir: avisa e mostra o texto quando não há voz', () => {
    setup(['listen']);
    press('Ouvir a frase');
    expect(screen.getByRole('alert').textContent).toContain('bye');
    press(/tchau/);
    press('Conferir');
    expect(heading()).toBe('Acertou!');
  });

  it('ordenar: monta, devolve e envia as peças', () => {
    const { store } = setup(['order']);
    press('am');
    press('am'); // devolve
    press('I');
    press('am');
    press('Ana');
    press('Conferir');
    expect(heading()).toBe('Acertou!');
    expect(events(store)[0]).toMatchObject({
      answer: { type: 'order', tokens: ['I', 'am', 'Ana'] },
    });
  });

  it('escrever: aceita Enter e envia o texto', () => {
    const { store } = setup(['type']);
    const input = screen.getByLabelText('Sua resposta');
    fireEvent.change(input, { target: { value: 'Hello' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(heading()).toBe('Acertou!');
    expect(events(store)[0]).toMatchObject({ answer: { type: 'type', text: 'Hello' } });
  });

  it('pares: liga os três e confere', () => {
    setup(['match']);
    for (const [target, pt] of [
      ['hello', 'olá'],
      ['bye', 'tchau'],
      ['thanks', 'obrigado'],
    ]) {
      press(target!);
      press(pt!);
    }
    press('Conferir');
    expect(heading()).toBe('Acertou!');
  });

  it('pares: um par errado já vale como falha, com pista', () => {
    setup(['match']);
    press('hello');
    press('tchau');
    expect(screen.getByText('Pense no cumprimento.')).toBeTruthy();
  });

  it('fala: sempre dá para pular, sem perder nada', () => {
    const { store } = setup(['speak', 'teach']);
    press('Falar agora');
    expect(screen.getByRole('status').textContent).toContain('pule');
    press('Pular fala');
    expect(screen.getByText('hello')).toBeTruthy();
    expect(events(store)[0]).toMatchObject({ answer: { type: 'speak', skipped: true } });
  });

  it('fala: compara o que o aparelho reconheceu', () => {
    vi.stubGlobal(
      'SpeechRecognition',
      class {
        onresult?: (e: unknown) => void;
        start() {
          this.onresult?.({ results: [[{ transcript: 'nice to meet you' }]] });
        }
        abort() {}
      },
    );
    setup(['speak']);
    press('Falar agora');
    expect(heading()).toBe('Acertou!');
  });
});

describe('sair, retomar e concluir', () => {
  it('retoma no passo em que parou', () => {
    const storage = memoryStorage();
    const first = setup(['teach', 'tip'], testGuest(storage));
    press('Continuar');
    first.unmount();
    setup(['teach', 'tip'], testGuest(storage));
    expect(heading()).toBe('Sorria');
    expect(screen.getByRole('link', { name: 'Sair e retomar depois' }).getAttribute('href')).toBe(
      '/curso/en',
    );
  });

  it('o segundo toque rápido no último Continuar não sai da conclusão', () => {
    setup(['teach']);
    press('Continuar', { detail: 1 });
    fireEvent.click(screen.getByRole('link', { name: 'Próxima lição' }), { detail: 2 });
    expect(screen.getByTestId('where').textContent).toBe('/');
  });

  it('conclui, guarda o evento para o envio e apaga a sessão', () => {
    const { store } = setup(['teach']);
    press('Continuar');
    expect(heading()).toBe('Lição concluída!');
    expect(store.session('en-pre-a1-u01-l01')).toBeUndefined();
    expect(events(store).map((e) => e.kind)).toEqual(['lessonCompleted']);
  });
});
