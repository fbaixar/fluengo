// @vitest-environment jsdom
import {
  courseIdSchema,
  storyCompletedRequestSchema,
  storySchema,
  type Story,
} from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoryList } from './StoryList.tsx';
import { storyState } from './reading.ts';
import { StoryReader, type Speak } from './StoryReader.tsx';
import type { StoryCompletedRequest } from './types.ts';

const files = import.meta.glob('../../../../content/*/stories/*.json', {
  eager: true,
  import: 'default',
});
const stories = Object.values(files).map((file) => storySchema.parse(file));
const find = (id: string) => stories.find((story) => story.id === id)!;
const coffee = find('en-story-just-a-coffee');
const tinto = find('es-CO-story-un-tinto-por-favor');

const silent: Speak = () => () => {};
type Props = Partial<Parameters<typeof StoryReader>[0]>;
function read(story: Story = coffee, props: Props = {}) {
  const onComplete = vi.fn<(event: StoryCompletedRequest) => void | Promise<unknown>>();
  const onExit = vi.fn();
  const view = render(
    <StoryReader story={story} speak={silent} onComplete={onComplete} onExit={onExit} {...props} />,
  );
  return { onComplete, onExit, ...view };
}
const press = (name: string | RegExp, init?: object) =>
  fireEvent.click(screen.getByRole('button', { name }), init);
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const option = (story: Story, scene: number, right: boolean) => {
  const question = story.scenes[scene]!.question!;
  return question.options.find((o) => (o.id === question.answerId) === right)!.text;
};

/** Responde certo (ou só continua) até a tela de conclusão. */
function finish(story: Story) {
  story.scenes.forEach((scene, index) => {
    if (scene.question) {
      press(option(story, index, true));
      press('Conferir');
    }
    press(index === story.scenes.length - 1 ? 'Concluir' : 'Continuar');
  });
}

afterEach(cleanup);

describe('lista de histórias', () => {
  it('mostra na ordem recebida, com nível e minutos, sem trancar nenhuma', () => {
    const onOpen = vi.fn();
    render(<StoryList stories={[coffee, tinto]} onOpen={onOpen} />);
    const buttons = within(screen.getByRole('list')).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      expect.stringContaining('Só um café'),
      expect.stringContaining('O tinto de dona Rosa'),
    ]);
    expect(buttons[0]!.textContent).toContain('A1 · 5 min');
    expect(buttons[1]!.textContent).toContain('Pré-A1 · 3 min');
    expect(buttons.every((b) => !b.hasAttribute('disabled'))).toBe(true);
    fireEvent.click(buttons[1]!);
    expect(onOpen).toHaveBeenCalledWith(tinto.id);
  });

  it('avisa quando ainda não há histórias', () => {
    render(<StoryList stories={[]} onOpen={() => {}} />);
    expect(screen.getByText(/Ainda não há histórias/)).toBeTruthy();
  });
});

describe('leitura', () => {
  it.each(stories.map((story) => [story.id, story] as const))(
    'lê %s do começo ao fim e entrega o evento no formato do contrato',
    async (_id, story) => {
      const { onComplete } = read(story);
      finish(story);
      await act(async () => {});
      expect(heading()).toBe('História concluída!');
      expect(onComplete).toHaveBeenCalledTimes(1);
      const event = storyCompletedRequestSchema.parse(onComplete.mock.calls[0]![0]);
      expect(event).toMatchObject({ course: story.course, storyId: story.id });
    },
  );

  it('tem histórias de en e es-CO e valida cada curso presente', () => {
    const courses = new Set(stories.map((story) => story.course));
    expect(courses.has('en')).toBe(true);
    expect(courses.has('es-CO')).toBe(true);
    for (const course of courses) {
      expect(courseIdSchema.parse(course)).toBe(course);
      const fromCourse = stories.filter((story) => story.course === course);
      expect(fromCourse.length).toBeGreaterThan(0);
      for (const story of fromCourse) {
        expect(storySchema.parse(story)).toEqual(story);
        expect(story.id.startsWith(`${course}-`)).toBe(true);
      }
    }
  });

  it('mostra uma cena por vez e leva o foco ao título', () => {
    read();
    expect(heading()).toBe('Cena 1 de 4');
    expect(document.activeElement?.textContent).toBe('Cena 1 de 4');
    expect(screen.queryByText(coffee.scenes[1]!.lines[0]!.target)).toBeNull();
    press(option(coffee, 0, true));
    press('Conferir');
    press('Continuar');
    expect(heading()).toBe('Cena 2 de 4');
    expect(document.activeElement?.textContent).toBe('Cena 2 de 4');
  });

  it('abre e fecha a tradução de cada fala por um botão', () => {
    read(tinto);
    const [first, second] = tinto.scenes[0]!.lines;
    const button = screen.getByRole('button', { name: new RegExp(literal(first!.target)) });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(first!.pt)).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(first!.pt)).toBeTruthy();
    expect(screen.queryByText(second!.pt)).toBeNull();
    fireEvent.click(button);
    expect(screen.queryByText(first!.pt)).toBeNull();
  });

  it('nomeia os personagens e traz o glossário', () => {
    read();
    expect(screen.getAllByText('Farid').length).toBeGreaterThan(0);
    expect(screen.getByText('Glossário')).toBeTruthy();
    expect(screen.getByText('vovó')).toBeTruthy();
  });

  it('dá a pista na primeira falha e a explicação depois da segunda', () => {
    read();
    const question = coffee.scenes[0]!.question!;
    press('Conferir');
    expect(screen.getByRole('status').textContent).toContain('Escolha');
    press(option(coffee, 0, false));
    press('Conferir');
    expect(screen.getByRole('status').textContent).toContain(question.hint);
    expect(screen.queryByText(question.explain)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
    // Sem nova escolha, Conferir não gasta a segunda tentativa.
    press('Conferir');
    expect(screen.queryByText(question.explain)).toBeNull();
    press(option(coffee, 0, false));
    press('Conferir');
    expect(screen.getByRole('status').textContent).toContain('× Resposta incorreta');
    expect(screen.getByRole('status').textContent).toContain(option(coffee, 0, true));
    expect(screen.getByRole('status').textContent).toContain(question.explain);
    press('Continuar');
    expect(heading()).toBe('Cena 2 de 4');
  });

  it('não pula cena no segundo toque rápido', () => {
    read();
    press(option(coffee, 0, true));
    press('Conferir', { detail: 1 });
    press('Continuar', { detail: 2 });
    press('Continuar', { detail: 1 });
    expect(heading()).toBe('Cena 1 de 4');
  });

  it('sai pela ação recebida', () => {
    const { onExit } = read();
    press('Sair da história');
    expect(onExit).toHaveBeenCalled();
  });

  it('guarda como lida só depois que a conclusão é guardada', async () => {
    localStorage.clear();
    const { onComplete } = read();
    finish(coffee);
    await act(async () => {});
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(storyState('guest', 'en', coffee.id)).toBe('read');
    expect(storyState('guest', 'es-CO', coffee.id)).toBe('new');
  });

  it('reenvia o mesmo evento, com o mesmo eventId', async () => {
    const onComplete = vi
      .fn<(event: StoryCompletedRequest) => Promise<void>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue();
    let ids = 0;
    read(tinto, {
      onComplete,
      newId: () => `00000000-0000-4000-8000-00000000000${++ids}`,
    });
    finish(tinto);
    await act(async () => {});
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível guardar');
    await act(async () => press('Enviar de novo'));
    expect(onComplete).toHaveBeenCalledTimes(2);
    expect(onComplete.mock.calls[1]![0]).toEqual(onComplete.mock.calls[0]![0]);
    expect(ids).toBe(1);
    expect(screen.getByRole('status').textContent).toContain('guardada');
  });
});

describe('envio da conclusão', () => {
  type Complete = (event: StoryCompletedRequest) => Promise<void>;
  function deferred() {
    let resolve!: () => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<void>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve, reject };
  }
  const success = () => screen.queryByRole('heading', { name: 'História concluída!' });

  it('só anuncia o sucesso depois que a promessa resolve', async () => {
    const first = deferred();
    read(tinto, { onComplete: vi.fn<Complete>().mockReturnValue(first.promise) });
    finish(tinto);
    expect(success()).toBeNull();
    expect(heading()).toBe('Enviando a conclusão');
    expect(document.activeElement?.textContent).toBe('Enviando a conclusão');
    await act(async () => first.resolve());
    expect(heading()).toBe('História concluída!');
    expect(document.activeElement?.textContent).toBe('História concluída!');
  });

  it('na falha e no reenvio, não anuncia sucesso até resolver', async () => {
    const first = deferred();
    const second = deferred();
    const onComplete = vi
      .fn<Complete>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    read(tinto, { onComplete });
    finish(tinto);
    await act(async () => first.reject(new Error('offline')));
    expect(success()).toBeNull();
    expect(heading()).toBe('Conclusão não guardada');
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe(String(tinto.scenes.length));
    press('Enviar de novo');
    expect(success()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Enviar de novo' })).toBeNull();
    await act(async () => second.resolve());
    expect(success()).toBeTruthy();
    expect(onComplete).toHaveBeenCalledTimes(2);
    expect(onComplete.mock.calls[1]![0]).toBe(onComplete.mock.calls[0]![0]);
  });

  it('o toque duplo em Concluir envia uma vez só', () => {
    const onComplete = vi.fn<Complete>().mockReturnValue(deferred().promise);
    read(tinto, { onComplete });
    tinto.scenes.slice(0, -1).forEach((scene, index) => {
      if (scene.question) {
        press(option(tinto, index, true));
        press('Conferir');
      }
      press('Continuar');
    });
    const last = tinto.scenes.length - 1;
    if (tinto.scenes[last]!.question) {
      press(option(tinto, last, true));
      press('Conferir');
    }
    const button = screen.getByRole('button', { name: 'Concluir' });
    fireEvent.click(button, { detail: 1 });
    fireEvent.click(button, { detail: 2 });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('o toque que caía no botão antigo não sai da tela quando a resposta chega', async () => {
    const first = deferred();
    const { onExit } = read(tinto, {
      onComplete: vi.fn<Complete>().mockReturnValue(first.promise),
    });
    finish(tinto);
    await act(async () => first.resolve());
    press('Voltar às histórias', { detail: 1 });
    expect(onExit).not.toHaveBeenCalled();
  });

  it('trata a retirada da função como falha e reenvia o mesmo evento quando ela volta', async () => {
    const onComplete = vi
      .fn<Complete>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue();
    let ids = 0;
    const newId = () => `00000000-0000-4000-8000-00000000000${++ids}`;
    const onExit = vi.fn();
    const view = (complete: Complete | undefined) => (
      <StoryReader
        story={tinto}
        speak={silent}
        onComplete={complete as Complete}
        onExit={onExit}
        newId={newId}
      />
    );
    const { rerender } = render(view(onComplete));
    finish(tinto);
    await act(async () => {});
    expect(heading()).toBe('Conclusão não guardada');
    expect(onComplete).toHaveBeenCalledTimes(1);
    rerender(view(undefined));
    await act(async () => press('Enviar de novo'));
    expect(heading()).toBe('Conclusão não guardada');
    expect(screen.queryByRole('heading', { name: 'História concluída!' })).toBeNull();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Enviar de novo' })).toBeTruthy();
    rerender(view(onComplete));
    await act(async () => press('Enviar de novo'));
    expect(heading()).toBe('História concluída!');
    expect(screen.getByRole('status').textContent).toContain('guardada');
    expect(onComplete).toHaveBeenCalledTimes(2);
    expect(onComplete.mock.calls[1]![0]).toBe(onComplete.mock.calls[0]![0]);
    expect(ids).toBe(1);
  });

  it('sem função recebida, trata a conclusão como não guardada e não anuncia sucesso', async () => {
    read(tinto, { onComplete: undefined as unknown as Complete });
    finish(tinto);
    await act(async () => {});
    expect(heading()).toBe('Conclusão não guardada');
    expect(screen.queryByRole('heading', { name: 'História concluída!' })).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível guardar');
    expect(screen.getByRole('button', { name: 'Enviar de novo' })).toBeTruthy();
  });
});

describe('áudio', () => {
  function recorder() {
    const spoken: { text: string; done: (ok: boolean) => void }[] = [];
    const cancel = vi.fn();
    const speak: Speak = (text, _course, done) => {
      spoken.push({ text, done });
      return cancel;
    };
    return { spoken, cancel, speak };
  }

  it('ouve uma fala, usando o texto a pronunciar quando houver', () => {
    const { spoken, speak } = recorder();
    const story = structuredClone(tinto);
    story.scenes[0]!.lines[0]!.say = 'pronúncia';
    read(story, { speak });
    press(/^Ouvir fala 1/);
    expect(spoken.map((s) => s.text)).toEqual(['pronúncia']);
  });

  it('ouve a cena fala por fala e permite parar', () => {
    const { spoken, cancel, speak } = recorder();
    read(tinto, { speak });
    const lines = tinto.scenes[0]!.lines.map((line) => line.say ?? line.target);
    press('Ouvir a cena');
    act(() => spoken[0]!.done(true));
    expect(spoken.map((s) => s.text)).toEqual(lines.slice(0, 2));
    press('Parar áudio');
    expect(cancel).toHaveBeenCalled();
    act(() => spoken[1]!.done(true));
    expect(spoken).toHaveLength(2);
  });

  it('segue a cena inteira quando o áudio termina na hora, e para ao sair', () => {
    const texts: string[] = [];
    const cancels: string[] = [];
    let sync = true;
    const speak: Speak = (text, _course, done) => {
      texts.push(text);
      if (sync && texts.length < tinto.scenes[0]!.lines.length) done(true);
      return () => cancels.push(text);
    };
    const view = read(tinto, { speak });
    press('Ouvir a cena');
    sync = false;
    expect(texts).toHaveLength(tinto.scenes[0]!.lines.length);
    view.unmount();
    expect(cancels).toEqual([texts.at(-1)]);
  });

  it('avisa e mostra o texto quando não há voz', () => {
    read(tinto, {
      speak: (_text, _course, done) => {
        done(false);
        return () => {};
      },
    });
    press(/^Ouvir fala 1/);
    expect(screen.getByRole('alert').textContent).toContain(tinto.scenes[0]!.lines[0]!.target);
  });
});

function literal(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
