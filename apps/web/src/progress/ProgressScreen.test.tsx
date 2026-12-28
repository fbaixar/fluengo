// @vitest-environment jsdom
import type { CourseId } from '@fluengo/contracts';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgressScreen, type ProgressScreenProps } from './ProgressScreen.tsx';
import {
  doneSummary,
  enDetail,
  esDetail,
  makeDetail,
  makeProgress,
  makeSummary,
  midProgress,
  midSummary,
  newSummary,
  twoCoursesSummary,
} from './testing.ts';

type SaveGoal = (course: CourseId, days: number) => void | Promise<unknown>;

let reduced = true;

beforeEach(() => {
  reduced = true;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reduced : false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(overrides: Partial<ProgressScreenProps> = {}) {
  const onSaveWeeklyGoal = vi.fn<SaveGoal>(async () => {});
  const onCreateAccount = vi.fn();
  const props: ProgressScreenProps = {
    summary: midSummary,
    course: 'en',
    detail: enDetail,
    onSaveWeeklyGoal,
    onCreateAccount,
    ...overrides,
  };
  const view = render(<ProgressScreen {...props} />);
  return { onSaveWeeklyGoal, onCreateAccount, props, ...view };
}

const dayButton = (days: number, word: 'dia' | 'dias') =>
  screen.getByRole('button', { name: `${days} ${word} por semana` });
const saveButton = () => screen.getByRole('button', { name: 'Salvar meta' });
const goalBar = () => screen.getByRole('progressbar', { name: 'Dias de estudo nesta semana' });
const expectGoalBar = (goal: number, daysThisWeek = 2) => {
  expect(goalBar().getAttribute('max')).toBe(String(goal));
  expect(goalBar().getAttribute('value')).toBe(String(Math.min(daysThisWeek, goal)));
};
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const group = (name: string) =>
  screen.getByRole('group', { name: new RegExp(`^${escape(name)}(?:\\.|$)`) });

describe('aluno novo', () => {
  it('mostra zeros, níveis em ordem e as três primeiras conquistas sem culpa', () => {
    setup({ summary: newSummary, guest: true });

    expect(screen.getByRole('heading', { level: 1, name: 'Seu progresso' })).toBeTruthy();
    expect(screen.getByText('Inglês')).toBeTruthy();
    expect(group('Dias de estudo: 0').getAttribute('aria-label')).toMatch(/Só aumentam/);
    expect(group('XP neste curso: 0').getAttribute('aria-label')).toMatch(/Não se gasta/);
    expect(group('Sementes: 0').getAttribute('aria-label')).toMatch(/Flui/);
    expect(screen.getByText('0 de 3 dias nesta semana')).toBeTruthy();
    expect(dayButton(3, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(saveButton().hasAttribute('disabled')).toBe(true);

    const levels = screen.getAllByRole('listitem').slice(0, 2);
    expect(levels[0]!.textContent).toContain('Pré-A1');
    expect(levels[0]!.textContent).toContain('0 de 4 lições');
    expect(levels[0]!.textContent).toContain('Nível atual');
    expect(levels[1]!.textContent).toContain('A1');
    expect(levels[1]!.textContent).toContain('0 de 2 lições');

    const achievements = within(screen.getByRole('region', { name: 'Próximas conquistas' }));
    expect(achievements.getByText('Primeira lição')).toBeTruthy();
    expect(achievements.getByText('5 lições')).toBeTruthy();
    expect(achievements.getByText('20 lições')).toBeTruthy();
    expect(achievements.getByText('0 de 1')).toBeTruthy();

    expect(screen.getByText(/visitante/i).textContent).toMatch(/quiser/i);
    expect(screen.queryByText(/ranking|vidas|sequência|perd|desist|atrasad/i)).toBeNull();
  });
});

describe('nível A2', () => {
  it('aparece na lista de níveis do progresso', () => {
    const detail = makeDetail('en');
    detail.course.levels = ['pre-a1', 'a1', 'a2'];
    detail.units.push({
      id: 'en-a2-u01',
      course: 'en',
      level: 'a2',
      order: 4,
      title: 'Unidade 1 de a2',
      goal: 'Praticar.',
      lessons: [
        {
          id: 'en-a2-u01-l01',
          order: 1,
          title: 'Lição 1.1',
          goal: 'Praticar.',
          minutes: 4,
          review: 'draft',
        },
        {
          id: 'en-a2-u01-l02',
          order: 2,
          title: 'Lição 1.2',
          goal: 'Praticar.',
          minutes: 4,
          review: 'draft',
        },
      ],
    });
    setup({
      detail,
      summary: makeSummary([makeProgress({ level: 'a2' })]),
    });

    const a2 = screen.getAllByRole('listitem').find((item) => item.textContent?.includes('A2'));
    expect(a2?.textContent).toContain('A2');
    expect(a2?.textContent).toContain('0 de 2 lições');
    expect(a2?.textContent).toContain('Nível atual');
    expect(screen.getByRole('progressbar', { name: 'A2: 0 de 2 lições concluídas' })).toBeTruthy();
  });
});

describe('meio do curso', () => {
  it('mostra dias da pessoa, XP do curso, meta e o que já foi feito em cada nível', () => {
    setup();

    expect(group('Dias de estudo: 12')).toBeTruthy();
    expect(group('XP neste curso: 70')).toBeTruthy();
    expect(group('Sementes: 35')).toBeTruthy();
    expect(screen.getByText('2 de 4 dias nesta semana')).toBeTruthy();
    expect(dayButton(4, 'dias').getAttribute('aria-pressed')).toBe('true');

    const preA1 = screen.getByRole('progressbar', {
      name: 'Pré-A1: 3 de 4 lições concluídas',
    });
    expect(preA1.getAttribute('value')).toBe('3');
    expect(preA1.getAttribute('max')).toBe('4');
    expect(screen.getByText(/3 de 4 lições/)).toBeTruthy();
    expect(screen.getByText('Nível atual')).toBeTruthy();
    const a1 = screen.getByRole('progressbar', { name: 'A1: 0 de 2 lições concluídas' });
    expect(a1.getAttribute('value')).toBe('0');

    const achievements = within(screen.getByRole('region', { name: 'Próximas conquistas' }));
    expect(achievements.getByText('3 de 5')).toBeTruthy();
    expect(achievements.getByText('2 de 3')).toBeTruthy();
    expect(achievements.getByText('0 de 1')).toBeTruthy();
    expect(achievements.getAllByRole('listitem')).toHaveLength(3);
  });

  it('separa XP de sementes no rótulo, na cor e no texto', () => {
    const { container } = setup();
    const xp = group('XP neste curso: 70');
    const seeds = group('Sementes: 35');

    expect(xp.classList.contains('pr-stat--xp')).toBe(true);
    expect(seeds.classList.contains('pr-stat--seeds')).toBe(true);
    expect(xp.classList.contains('pr-stat--seeds')).toBe(false);
    expect(xp.textContent).toContain('XP neste curso');
    expect(xp.textContent).not.toMatch(/semente/i);
    expect(seeds.textContent).toContain('Sementes');
    expect(seeds.textContent).not.toMatch(/XP/);
    expect(container.textContent).not.toMatch(/70 sementes|35 XP/);
  });

  it('só mostra o convite de conta para visitante', () => {
    const { onCreateAccount } = setup({ guest: true });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(onCreateAccount).toHaveBeenCalledTimes(1);

    cleanup();
    setup({ guest: false });
    expect(screen.queryByRole('button', { name: 'Criar conta' })).toBeNull();
    expect(screen.queryByText(/visitante/i)).toBeNull();
  });
});

describe('tudo concluído', () => {
  it('marca os dois níveis e avisa que as conquistas acabaram', () => {
    setup({ summary: doneSummary, course: 'en', detail: enDetail });

    expect(group('Dias de estudo: 30')).toBeTruthy();
    expect(group('XP neste curso: 520')).toBeTruthy();
    expect(group('Sementes: 260')).toBeTruthy();
    expect(screen.getByText('Meta da semana concluída · 5 dias de estudo')).toBeTruthy();
    expect(screen.getByText('Você concluiu todos os níveis deste curso.')).toBeTruthy();
    expect(screen.getAllByText(/Concluído/)).toHaveLength(2);
    expect(screen.queryByText('Nível atual')).toBeNull();
    expect(
      screen.getByRole('progressbar', { name: 'Pré-A1: 4 de 4 lições concluídas' }),
    ).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'A1: 2 de 2 lições concluídas' })).toBeTruthy();
    expect(screen.getByText('Você já conquistou todas as 12 conquistas disponíveis.')).toBeTruthy();
  });
});

describe('menos de três conquistas restantes', () => {
  it.each([
    [1, 'Falta só 1 conquista para completar as 12.'],
    [2, 'Faltam só 2 conquistas para completar as 12.'],
  ] as const)('mostra exatamente %i conquista(s) restante(s)', (count, note) => {
    const progress = makeProgress({
      ...midProgress,
      nextAchievements: [
        { id: 'sete-dias', title: '7 dias de estudo', current: 6, target: 7 },
        { id: 'mil-xp', title: '1000 XP', current: 910, target: 1000 },
      ].slice(0, count),
    });
    setup({ summary: makeSummary([progress], midSummary) });
    const region = within(screen.getByRole('region', { name: 'Próximas conquistas' }));

    expect(region.getByText(note)).toBeTruthy();
    expect(region.getAllByRole('listitem')).toHaveLength(count);
    expect(region.queryByText('20 lições')).toBeNull();
    expect(region.queryByText('Primeira unidade')).toBeNull();
  });

  it('mostra mensagem própria quando não falta nenhuma', () => {
    setup({ summary: doneSummary });
    const region = within(screen.getByRole('region', { name: 'Próximas conquistas' }));
    expect(region.queryByRole('listitem')).toBeNull();
    expect(region.getByText(/todas as 12 conquistas/)).toBeTruthy();
  });
});

describe('troca de curso', () => {
  it('troca os dados do curso e mantém os dias de estudo da pessoa', () => {
    const { rerender, onSaveWeeklyGoal } = setup({ summary: twoCoursesSummary });

    expect(group('XP neste curso: 70')).toBeTruthy();
    expect(group('Dias de estudo: 12')).toBeTruthy();
    expect(dayButton(4, 'dias').getAttribute('aria-pressed')).toBe('true');

    rerender(
      <ProgressScreen
        summary={twoCoursesSummary}
        course="es-CO"
        detail={esDetail}
        onSaveWeeklyGoal={onSaveWeeklyGoal}
        onCreateAccount={() => {}}
      />,
    );

    expect(screen.getByText('Espanhol colombiano')).toBeTruthy();
    expect(group('XP neste curso: 15')).toBeTruthy();
    expect(group('Dias de estudo: 12')).toBeTruthy();
    expect(group('Sementes: 35')).toBeTruthy();
    expect(screen.queryByText('70 XP')).toBeNull();
    expect(dayButton(5, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(
      screen.getByRole('progressbar', { name: 'Pré-A1: 1 de 4 lições concluídas' }),
    ).toBeTruthy();
    const levels = screen.getAllByRole('listitem').slice(0, 2);
    expect(levels[0]!.textContent).toContain('Pré-A1');
    expect(levels[1]!.textContent).toContain('A1');
  });
});

describe('meta semanal', () => {
  it('ajusta de 1 a 7 dias e salva só depois que a promessa resolve', async () => {
    let resolve!: () => void;
    const pending = new Promise<void>((done) => {
      resolve = done;
    });
    const onSave = vi.fn<SaveGoal>(() => pending);
    setup({ onSaveWeeklyGoal: onSave });

    expect(
      Array.from({ length: 7 }, (_, i) => dayButton(i + 1, i === 0 ? 'dia' : 'dias')).map(
        (button) => button.textContent,
      ),
    ).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    expect(screen.queryByRole('button', { name: '8 dias por semana' })).toBeNull();

    fireEvent.click(dayButton(7, 'dias'));
    expect(dayButton(7, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(dayButton(4, 'dias').getAttribute('aria-pressed')).toBe('false');
    expect(saveButton().hasAttribute('disabled')).toBe(false);

    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith('en', 7);
    expect(screen.getByRole('status').textContent).toBe('Salvando meta…');
    expect(screen.queryByText('Meta salva.')).toBeNull();
    expect(saveButton().hasAttribute('disabled')).toBe(true);

    await act(async () => {
      resolve();
      await pending;
    });
    expect(screen.getByRole('status').textContent).toBe('Meta salva.');
    expect(saveButton().hasAttribute('disabled')).toBe(true);
  });

  it('usa a meta confirmada no resumo, na conclusão e no máximo da barra', async () => {
    const onSave = vi.fn<SaveGoal>(async () => {});
    setup({ onSaveWeeklyGoal: onSave });

    expect(screen.getByText('2 de 4 dias nesta semana')).toBeTruthy();
    expectGoalBar(4);

    fireEvent.click(dayButton(7, 'dias'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expect(onSave).toHaveBeenLastCalledWith('en', 7);
    expect(dayButton(7, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('2 de 7 dias nesta semana')).toBeTruthy();
    expect(screen.queryByText(/Meta da semana concluída/)).toBeNull();
    expectGoalBar(7);
    expect(saveButton().hasAttribute('disabled')).toBe(true);

    fireEvent.click(dayButton(2, 'dias'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expect(screen.getByText('Meta da semana concluída · 2 dias de estudo')).toBeTruthy();
    expectGoalBar(2);

    fireEvent.click(dayButton(1, 'dia'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expect(screen.getByText('Meta da semana concluída · 2 dias de estudo')).toBeTruthy();
    expectGoalBar(1);

    fireEvent.click(dayButton(3, 'dias'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expect(screen.getByText('2 de 3 dias nesta semana')).toBeTruthy();
    expect(screen.queryByText(/Meta da semana concluída/)).toBeNull();
    expectGoalBar(3);
    expect(onSave).toHaveBeenCalledTimes(4);
  });

  it('mantém escolha, resumo e barra quando falha e deixa tentar de novo', async () => {
    const onSave = vi.fn<SaveGoal>(async () => {
      throw new Error('sem rede');
    });
    setup({ onSaveWeeklyGoal: onSave });

    fireEvent.click(dayButton(1, 'dia'));
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Não deu para salvar a meta agora. Tente de novo.',
      ),
    );
    expect(screen.queryByText('Meta salva.')).toBeNull();
    expect(dayButton(1, 'dia').getAttribute('aria-pressed')).toBe('true');
    expect(saveButton().hasAttribute('disabled')).toBe(false);
    expect(screen.getByText('2 de 4 dias nesta semana')).toBeTruthy();
    expectGoalBar(4);

    onSave.mockResolvedValueOnce(undefined);
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Meta da semana concluída · 2 dias de estudo')).toBeTruthy();
    expectGoalBar(1);

    // Falhar depois de já ter uma meta confirmada também não mexe no resumo nem na barra.
    onSave.mockRejectedValueOnce(new Error('sem rede'));
    fireEvent.click(dayButton(5, 'dias'));
    fireEvent.click(saveButton());
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Não deu para salvar a meta agora. Tente de novo.',
      ),
    );
    expect(screen.getByText('Meta da semana concluída · 2 dias de estudo')).toBeTruthy();
    expectGoalBar(1);
    expect(dayButton(5, 'dias').getAttribute('aria-pressed')).toBe('true');

    onSave.mockResolvedValueOnce(undefined);
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expect(screen.getByText('2 de 5 dias nesta semana')).toBeTruthy();
    expectGoalBar(5);
    expect(onSave).toHaveBeenCalledTimes(4);
  });

  it('guarda a meta confirmada por curso na ida e volta com as mesmas props', async () => {
    const onSave = vi.fn<SaveGoal>(async () => {});
    const { rerender, onCreateAccount } = setup({
      summary: twoCoursesSummary,
      onSaveWeeklyGoal: onSave,
    });
    const renderCourse = (course: 'en' | 'es-CO') =>
      rerender(
        <ProgressScreen
          summary={twoCoursesSummary}
          course={course}
          detail={course === 'en' ? enDetail : esDetail}
          onSaveWeeklyGoal={onSave}
          onCreateAccount={onCreateAccount}
        />,
      );

    fireEvent.click(dayButton(7, 'dias'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expect(screen.getByText('2 de 7 dias nesta semana')).toBeTruthy();
    expectGoalBar(7);

    renderCourse('es-CO');
    expect(dayButton(5, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('2 de 5 dias nesta semana')).toBeTruthy();
    expectGoalBar(5);
    fireEvent.click(dayButton(6, 'dias'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expect(screen.getByText('2 de 6 dias nesta semana')).toBeTruthy();
    expectGoalBar(6);

    renderCourse('en');
    expect(dayButton(7, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('2 de 7 dias nesta semana')).toBeTruthy();
    expect(screen.queryByText('2 de 4 dias nesta semana')).toBeNull();
    expectGoalBar(7);
    expect(saveButton().hasAttribute('disabled')).toBe(true);

    renderCourse('es-CO');
    expect(dayButton(6, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('2 de 6 dias nesta semana')).toBeTruthy();
    expectGoalBar(6);
    expect(saveButton().hasAttribute('disabled')).toBe(true);
  });

  it('adota um resumo novo só quando a origem traz um valor diferente', async () => {
    const onSave = vi.fn<SaveGoal>(async () => {});
    const { rerender, onCreateAccount } = setup({ onSaveWeeklyGoal: onSave });
    const renderSummary = (summary: typeof midSummary) =>
      rerender(
        <ProgressScreen
          summary={summary}
          course="en"
          detail={enDetail}
          onSaveWeeklyGoal={onSave}
          onCreateAccount={onCreateAccount}
        />,
      );

    fireEvent.click(dayButton(7, 'dias'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Meta salva.'));
    expectGoalBar(7);

    // Outro objeto de resumo, mas a origem ainda manda a meta antiga 4: fica a confirmada 7.
    renderSummary(makeSummary([{ ...midProgress, xp: 90 }], { ...midSummary, xp: 115, seeds: 40 }));
    expect(dayButton(7, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('2 de 7 dias nesta semana')).toBeTruthy();
    expectGoalBar(7);
    expect(screen.getByRole('status').textContent).toBe('Meta salva.');

    // A origem finalmente confirma 7: tudo continua igual.
    renderSummary(makeSummary([{ ...midProgress, weeklyGoal: 7 }], midSummary));
    expect(dayButton(7, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('2 de 7 dias nesta semana')).toBeTruthy();
    expectGoalBar(7);

    // A origem traz um valor realmente novo (5): resumo, barra e escolha acompanham.
    renderSummary(makeSummary([{ ...midProgress, weeklyGoal: 5 }], midSummary));
    expect(dayButton(5, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(dayButton(7, 'dias').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('2 de 5 dias nesta semana')).toBeTruthy();
    expectGoalBar(5);
    expect(saveButton().hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText('Meta salva.')).toBeNull();
  });

  it('ignora o toque duplo enquanto a meta está sendo salva', async () => {
    let resolve!: () => void;
    const pending = new Promise<void>((done) => {
      resolve = done;
    });
    const onSave = vi.fn<SaveGoal>(() => pending);
    setup({ onSaveWeeklyGoal: onSave });
    fireEvent.click(dayButton(5, 'dias'));
    const button = saveButton();

    fireEvent.click(button, { detail: 1 });
    fireEvent.click(button, { detail: 2 });
    fireEvent.click(button, { detail: 1 });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('en', 5);

    await act(async () => {
      resolve();
      await pending;
    });
    expect(screen.getByRole('status').textContent).toBe('Meta salva.');
    fireEvent.click(saveButton(), { detail: 1 });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('não apaga o ajuste em andamento quando as props mudam', () => {
    const { rerender, onCreateAccount, onSaveWeeklyGoal } = setup();
    fireEvent.click(dayButton(6, 'dias'));

    const refreshed = makeSummary(
      [{ ...midProgress, xp: 90, completedLessonIds: [...midProgress.completedLessonIds] }],
      { ...midSummary, xp: 115 },
    );
    rerender(
      <ProgressScreen
        summary={refreshed}
        course="en"
        detail={enDetail}
        onSaveWeeklyGoal={onSaveWeeklyGoal}
        onCreateAccount={onCreateAccount}
      />,
    );
    expect(dayButton(6, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(saveButton().hasAttribute('disabled')).toBe(false);

    const externalGoal = makeSummary([{ ...midProgress, weeklyGoal: 2 }], midSummary);
    rerender(
      <ProgressScreen
        summary={externalGoal}
        course="en"
        detail={enDetail}
        onSaveWeeklyGoal={onSaveWeeklyGoal}
        onCreateAccount={onCreateAccount}
      />,
    );
    expect(dayButton(6, 'dias').getAttribute('aria-pressed')).toBe('true');
    expect(saveButton().hasAttribute('disabled')).toBe(false);

    rerender(
      <ProgressScreen
        summary={twoCoursesSummary}
        course="es-CO"
        detail={esDetail}
        onSaveWeeklyGoal={onSaveWeeklyGoal}
        onCreateAccount={onCreateAccount}
      />,
    );
    expect(dayButton(5, 'dias').getAttribute('aria-pressed')).toBe('true');

    rerender(
      <ProgressScreen
        summary={externalGoal}
        course="en"
        detail={enDetail}
        onSaveWeeklyGoal={onSaveWeeklyGoal}
        onCreateAccount={onCreateAccount}
      />,
    );
    expect(dayButton(6, 'dias').getAttribute('aria-pressed')).toBe('true');
  });

  it('mantém o progresso da pessoa ao trocar de curso e voltar', () => {
    const { rerender, onSaveWeeklyGoal, onCreateAccount } = setup({ summary: twoCoursesSummary });
    const before = group('Dias de estudo: 12').getAttribute('aria-label');

    rerender(
      <ProgressScreen
        summary={twoCoursesSummary}
        course="es-CO"
        detail={esDetail}
        onSaveWeeklyGoal={onSaveWeeklyGoal}
        onCreateAccount={onCreateAccount}
      />,
    );
    expect(group('Dias de estudo: 12').getAttribute('aria-label')).toBe(before);
  });
});

describe('números animados', () => {
  it('com movimento reduzido mostra o total na hora e entrega o total ao leitor de tela', () => {
    const frames = vi.fn();
    vi.stubGlobal('requestAnimationFrame', frames);
    setup();

    expect(frames).not.toHaveBeenCalled();
    expect(group('XP neste curso: 70').textContent).toBe('70XP neste cursoNão se gasta.');
    expect(group('Dias de estudo: 12').textContent).toContain('12');
    expect(group('Sementes: 35').textContent).toContain('35');
  });

  it('anima até o total e já deixa o total no rótulo acessível', () => {
    reduced = false;
    let next = 0;
    const queued = new Map<number, FrameRequestCallback>();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      next += 1;
      queued.set(next, callback);
      return next;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => queued.delete(id));
    setup();

    const xp = group('XP neste curso: 70');
    expect(xp.textContent).toBe('0XP neste cursoNão se gasta.');
    expect(xp.getAttribute('aria-label')).toBe('XP neste curso: 70. Não se gasta.');

    act(() => {
      for (const [id, run] of [...queued]) {
        queued.delete(id);
        run(100);
      }
    });
    expect(xp.textContent).toBe('0XP neste cursoNão se gasta.');
    act(() => {
      for (const [id, run] of [...queued]) {
        queued.delete(id);
        run(460);
      }
    });
    expect(xp.textContent).toBe('35XP neste cursoNão se gasta.');
    act(() => {
      for (const [id, run] of [...queued]) {
        queued.delete(id);
        run(820);
      }
    });
    expect(xp.textContent).toBe('70XP neste cursoNão se gasta.');
  });

  it('entrega o total quando a página já está ou fica oculta', () => {
    reduced = false;
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    try {
      setup();
      expect(group('XP neste curso: 70').textContent).toContain('70');
      cleanup();

      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      setup();
      expect(group('XP neste curso: 70').textContent).toContain('0');
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(group('XP neste curso: 70').textContent).toContain('70');
    } finally {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    }
  });
});
