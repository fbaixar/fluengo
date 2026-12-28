// Progresso de um visitante como o servidor devolve, só com o que as telas dos testes olham.
import { fluiStageSchema, type CourseId } from '@fluengo/contracts';

interface State {
  completed: Partial<Record<CourseId, string[]>>;
  goal?: number | undefined;
  name?: string | undefined;
}

export function progressServer(initial: State = { completed: {} }) {
  const state = initial;
  const done = () => Object.values(state.completed).flat();
  const [egg, chick] = fluiStageSchema.options;
  const stage = () => (done().length > 0 ? chick : egg);
  const flui = () => ({
    xp: done().length * 10,
    seeds: 0,
    stage: stage(),
    name: state.name ?? null,
    displayName: `${state.name ?? 'Meu'}-Flui`,
    affection: 0,
    reactions: [],
    owned: [],
    food: {},
    wearing: {},
  });
  const course = (id: CourseId) => {
    const completed = state.completed[id] ?? [];
    return {
      course: id,
      level: 'pre-a1' as const,
      xp: completed.length * 10,
      studyDays: done().length > 0 ? 1 : 0,
      weeklyGoal: state.goal ?? 3,
      daysThisWeek: done().length > 0 ? 1 : 0,
      completedLessonIds: completed,
      nextAchievements: [],
    };
  };
  /** `undefined` quando a rota não é de progresso. */
  function handle(url: string, init?: RequestInit): Response | undefined {
    const { pathname, searchParams } = new URL(url, 'http://site');
    const path = pathname.replace(/^\/api/, '');
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, never>) : undefined;
    if (path === '/progress') return Response.json(course(searchParams.get('course') as CourseId));
    if (path === '/progress/summary') {
      const { xp, seeds } = flui();
      return Response.json({
        xp,
        seeds,
        stage: stage(),
        studyDays: done().length > 0 ? 1 : 0,
        daysThisWeek: done().length > 0 ? 1 : 0,
        courses: (['en', 'es-CO', 'en-es', 'pt-BR'] as const).map(course),
      });
    }
    if (path === '/progress/weekly-goal') {
      state.goal = body!.days;
      return new Response(null, { status: 204 });
    }
    if (path === '/flui/name') state.name = body!.name;
    if (path === '/flui' || path === '/flui/name') return Response.json(flui());
    if (path === '/shop') return Response.json({ seeds: 0, items: [] });
    if (path === '/review') return Response.json({ items: [] });
    if (path === '/device/consent') {
      const none = { granted: false, textVersion: null, decidedAt: null };
      return Response.json({ statistics: none, ads: none });
    }
    if (path === '/device/registration') {
      const visit = '11111111-1111-4111-8111-111111111111';
      return Response.json({ deviceId: visit, visit });
    }
    if (path === '/progress/lessons' || path === '/progress/stories')
      return Response.json({ eventId: body!.eventId, xpAwarded: 10 });
    if (path === '/review/answers')
      return Response.json({ eventId: body!.eventId, result: 'correct', xpAwarded: 1 });
    if (path === '/progress/sync') {
      const events = (body as unknown as { events: { eventId: string }[] }).events;
      return Response.json({
        results: events.map(({ eventId }) => ({ eventId, status: 'applied' })),
      });
    }
    return undefined;
  }
  return { state, handle };
}
