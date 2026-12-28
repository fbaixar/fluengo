// @vitest-environment jsdom
import type { CourseId, CourseDetail, Story } from '@fluengo/contracts';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { makeDetail } from '../progress/testing.ts';
import { guestStore } from '../storage/guest.ts';
import { memoryCaches } from '../testing/cacheStorage.ts';
import { makeLesson, version } from '../testing/lesson.ts';

configure({ asyncUtilTimeout: 5000 });

const courses = ['en', 'es-CO', 'en-es', 'pt-BR'] as const;
const details = Object.fromEntries(courses.map((id) => [id, makeDetail(id)])) as Record<
  CourseId,
  CourseDetail
>;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...(status === 200 && {
        etag: '"teste"',
        'cache-control': 'public, max-age=60, must-revalidate',
      }),
    },
  });
const pretty = (course: CourseId) => details[course].course.title;

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <App />
    </MemoryRouter>,
  );
}

function reducedMotion() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

const lessonResponse = (lessonId: string) => ({
  lesson: { ...makeLesson('teach'), id: lessonId, unitId: `${lessonId.split('-l0')[0]}` },
  version,
});

const story: Story = {
  id: 'pt-BR-story-teste',
  course: 'pt-BR',
  level: 'pre-a1',
  fromUnitId: 'pt-BR-pre-a1-u01',
  title: { target: 'Oi', pt: 'Hola' },
  summary: 'Uma história.',
  minutes: 2,
  review: 'draft',
  characters: [{ id: 'ana', name: 'Ana', role: 'amiga' }],
  glossary: [],
  scenes: [
    {
      id: 'c01',
      lines: [{ speaker: 'ana', target: 'Oi!', pt: '¡Hola!' }],
    },
  ],
};

interface Options {
  courses?: (from: string) => Promise<Response> | Response;
  onCall?: (url: string) => void;
}

function apiMock(options: Options = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    options.onCall?.(url);
    if (url.startsWith('/api/courses?from=')) {
      const from = new URL(url, 'http://x').searchParams.get('from') ?? '';
      const answer =
        options.courses?.(from) ??
        json({
          courses: courses.map((id) => details[id].course).filter((course) => course.from === from),
        });
      return answer instanceof Promise ? answer : answer;
    }
    const list = url.match(/^\/api\/courses\/([^/?]+)\/stories$/);
    if (list) return json({ stories: [] });
    const storyMatch = url.match(/^\/api\/stories\/([^/?]+)$/);
    if (storyMatch) return json({ story, version });
    const courseMatch = url.match(/^\/api\/courses\/([^/?]+)$/);
    if (courseMatch) {
      const id = decodeURIComponent(courseMatch[1]!) as CourseId;
      const detail = details[id];
      return detail ? json(detail) : json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
    }
    const lessonMatch = url.match(/^\/api\/lessons\/([^/?]+)$/);
    if (lessonMatch) return json(lessonResponse(decodeURIComponent(lessonMatch[1]!)));
    if (url.endsWith('/session')) return json({ user: null });
    return json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
  });
}

beforeEach(() => {
  localStorage.clear();
  reducedMotion();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('primeira visita e destinos', () => {
  it('mostra a escolha antes da apresentação e depois abre a apresentação', async () => {
    vi.stubGlobal('fetch', apiMock());
    open('/');
    expect(screen.getByRole('heading', { name: /Qual idioma/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hablo español/ }));
    expect(
      await screen.findByRole('heading', { name: 'Um novo idioma começa com um oi.' }),
    ).toBeTruthy();
    expect(localStorage.getItem('fluengo.language')).toBe('es-CO');
  });

  it('link direto na primeira visita mantém o destino depois da escolha', async () => {
    vi.stubGlobal('fetch', apiMock());
    open('/curso/en-es');
    expect(screen.getByRole('heading', { name: /Qual idioma/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hablo español/ }));
    expect(
      await screen.findByRole('heading', { level: 2, name: details['en-es'].units[0]!.title }),
    ).toBeTruthy();
    expect(screen.getByTestId('where').textContent).toBe('/curso/en-es');
    expect(localStorage.getItem('fluengo.language')).toBe('es-CO');
  });

  it.each([
    ['/recuperar-senha/', 'Recuperar senha'],
    ['/Criar-Conta/', 'Criar conta'],
    ['/ENTRAR/', 'Entrar'],
  ])(
    'conta e senha em %s usam a rota do roteador sem bloquear nem salvar',
    async (path, heading) => {
      vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['es-CO']);
      vi.stubGlobal('fetch', apiMock());
      open(path);
      expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: /Qual idioma/ })).toBeNull();
      expect(localStorage.getItem('fluengo.language')).toBeNull();
    },
  );

  it('visitante antigo com progresso não é perguntado e fica com pt-BR salvo', async () => {
    guestStore.setCourse('en');
    vi.stubGlobal('fetch', apiMock());
    open('/curso/en');
    expect(
      await screen.findByRole('heading', { level: 2, name: details.en.units[0]!.title }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Qual idioma/ })).toBeNull();
    expect(localStorage.getItem('fluengo.language')).toBe('pt-BR');
  });
});

describe('lista de cursos por idioma', () => {
  it('pede GET /courses?from= e a chave inclui o idioma, sem mostrar a lista antiga na troca', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    let release!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      apiMock({
        onCall: (url) => calls.push(url),
        courses: (from) =>
          from === 'es-CO'
            ? pending
            : json({ courses: [details.en.course, details['es-CO'].course] }),
      }),
    );
    open('/idiomas');
    expect(await screen.findByRole('link', { name: pretty('en') })).toBeTruthy();
    expect(screen.getByRole('link', { name: pretty('es-CO') })).toBeTruthy();
    expect(calls).toContain('/api/courses?from=pt-BR');

    fireEvent(
      window,
      new StorageEvent('storage', {
        key: 'fluengo.language',
        oldValue: 'pt-BR',
        newValue: 'es-CO',
      }),
    );
    expect(screen.queryByRole('link', { name: pretty('en') })).toBeNull();
    expect(screen.getByText('Carregando…')).toBeTruthy();
    expect(calls).toContain('/api/courses?from=es-CO');

    release(json({ courses: [details['en-es'].course, details['pt-BR'].course] }));
    expect(await screen.findByRole('link', { name: pretty('en-es') })).toBeTruthy();
    expect(screen.getByRole('link', { name: pretty('pt-BR') })).toBeTruthy();
    expect(screen.queryByRole('link', { name: pretty('en') })).toBeNull();
  });
});

describe('troca no perfil', () => {
  it('guarda a troca, mantém o progresso e escolhe o primeiro curso já começado do novo público', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    guestStore.setCourse('en');
    guestStore.completeLesson({
      course: 'pt-BR',
      lessonId: 'pt-BR-pre-a1-u01-l01',
      lessonVersion: version,
      units: [],
    });
    const xp = guestStore.xp();
    vi.stubGlobal('fetch', apiMock());
    open('/perfil');
    expect(await screen.findByRole('heading', { name: 'Seu progresso' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar idioma' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar' }));
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/idiomas'));
    expect(localStorage.getItem('fluengo.language')).toBe('es-CO');
    await waitFor(() => expect(guestStore.course()).toBe('pt-BR'));
    expect(guestStore.xp()).toBe(xp);
  });

  it('sem curso do novo público já começado, vai para /idiomas e mantém o curso atual', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    guestStore.setCourse('en');
    guestStore.completeLesson({
      course: 'en',
      lessonId: 'en-pre-a1-u01-l01',
      lessonVersion: version,
      units: [],
    });
    vi.stubGlobal('fetch', apiMock());
    open('/perfil');
    await screen.findByRole('heading', { name: 'Seu progresso' });
    fireEvent.click(screen.getByRole('button', { name: 'Trocar idioma' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar' }));
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/idiomas'));
    expect(localStorage.getItem('fluengo.language')).toBe('es-CO');
    await waitFor(() => expect(screen.getByRole('link', { name: pretty('en-es') })).toBeTruthy());
    expect(guestStore.course()).toBe('en');
  });
});

describe('WrongAudience em link direto', () => {
  const notice = () =>
    screen.findByRole('heading', { name: 'Este curso é para quem fala espanhol' });

  it('mostra o aviso em curso, lição, nível e histórias sem começar o conteúdo errado', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    const calls: string[] = [];
    vi.stubGlobal('fetch', apiMock({ onCall: (url) => calls.push(url) }));

    open('/curso/en-es');
    expect(await notice()).toBeTruthy();
    cleanup();
    calls.length = 0;

    open('/licao/en-es-pre-a1-u01-l01');
    expect(await notice()).toBeTruthy();
    expect(screen.getByTestId('where').textContent).toBe('/curso/en-es/licao/en-es-pre-a1-u01-l01');
    expect(calls.some((url) => url.includes('/api/lessons/'))).toBe(false);
    cleanup();
    calls.length = 0;

    const record = vi.spyOn(guestStore, 'recordAnswer');
    const complete = vi.spyOn(guestStore, 'completeLesson');
    open('/curso/en-es/licao/en-es-pre-a1-u01-l01');
    expect(await notice()).toBeTruthy();
    expect(record).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
    expect(calls.some((url) => url.includes('/api/lessons/'))).toBe(false);
    expect(guestStore.unsent()).toBe(0);
    cleanup();
    calls.length = 0;

    open('/nivel/en-es');
    expect(await notice()).toBeTruthy();
    expect(calls.some((url) => url.includes('/api/placement'))).toBe(false);
    cleanup();
    calls.length = 0;

    open('/historias/pt-BR-story-teste');
    expect(await notice()).toBeTruthy();
    expect(calls.some((url) => url.includes('/api/stories/'))).toBe(false);
  });

  it.each([
    '/historias',
    '/praticar',
    '/praticar/revisao',
    '/praticar/jogo',
    '/ninho',
    '/ninho/loja',
    '/perfil',
  ])('mostra o aviso em %s quando o curso em estado é do outro público', async (path) => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    guestStore.setCourse('en-es');
    const calls: string[] = [];
    vi.stubGlobal('fetch', apiMock({ onCall: (url) => calls.push(url) }));
    open(path);
    expect(await notice()).toBeTruthy();
    expect(calls.filter((url) => !url.endsWith('/api/courses/en-es'))).toEqual([]);
  });

  it('trocar para o idioma do curso libera o conteúdo; ver os meus cursos vai para a lista', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    vi.stubGlobal('fetch', apiMock());
    open('/curso/es-CO');
    expect(
      await screen.findByRole('heading', { level: 2, name: details['es-CO'].units[0]!.title }),
    ).toBeTruthy();

    cleanup();
    open('/curso/pt-BR');
    const wrong = await screen.findByRole('heading', {
      name: 'Este curso é para quem fala espanhol',
    });
    expect(wrong).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver os meus cursos' }));
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/idiomas'));
    expect(await screen.findByRole('link', { name: pretty('en') })).toBeTruthy();
  });

  it('link direto certo e errado para os quatro cursos', async () => {
    vi.stubGlobal('fetch', apiMock());
    localStorage.setItem('fluengo.language', 'es-CO');
    open('/curso/en-es');
    expect(
      await screen.findByRole('heading', { level: 2, name: details['en-es'].units[0]!.title }),
    ).toBeTruthy();
    cleanup();

    open('/curso/pt-BR');
    expect(
      await screen.findByRole('heading', { level: 2, name: details['pt-BR'].units[0]!.title }),
    ).toBeTruthy();
    cleanup();

    localStorage.setItem('fluengo.language', 'pt-BR');
    open('/curso/en-es');
    expect(await notice()).toBeTruthy();
    cleanup();

    open('/curso/en');
    expect(
      await screen.findByRole('heading', { level: 2, name: details.en.units[0]!.title }),
    ).toBeTruthy();
  });

  it('lição do público certo abre com o curso do URL', async () => {
    localStorage.setItem('fluengo.language', 'es-CO');
    vi.stubGlobal('fetch', apiMock());
    open('/licao/pt-BR-pre-a1-u01-l01');
    expect(await screen.findByRole('heading', { name: 'Nova expressão' })).toBeTruthy();
    expect(screen.getByTestId('where').textContent).toBe('/curso/pt-BR/licao/pt-BR-pre-a1-u01-l01');
  });

  it('lição de outro curso no URL não é baixada nem guardada antes de conferir se pertence ao curso', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    const storage = memoryCaches();
    vi.stubGlobal('caches', storage);
    const calls: string[] = [];
    vi.stubGlobal('fetch', apiMock({ onCall: (url) => calls.push(url) }));
    open('/curso/en/licao/en-es-pre-a1-u01-l01');
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeTruthy();
    expect(calls.some((url) => url.includes('/api/lessons/'))).toBe(false);
    expect(calls.some((url) => url.endsWith('/api/courses/en'))).toBe(true);
    expect(storage.entries()).toEqual({ 'fluengo-public-v1': ['/api/courses/en'] });
  });

  it('lição certa guarda a atual e a próxima do mesmo curso automaticamente', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    const storage = memoryCaches();
    vi.stubGlobal('caches', storage);
    const calls: string[] = [];
    vi.stubGlobal('fetch', apiMock({ onCall: (url) => calls.push(url) }));
    open('/curso/en/licao/en-pre-a1-u01-l01');
    expect(await screen.findByRole('heading', { name: 'Nova expressão' })).toBeTruthy();
    await waitFor(() =>
      expect(calls.filter((url) => url.includes('/api/lessons/')).sort()).toEqual([
        '/api/lessons/en-pre-a1-u01-l01',
        '/api/lessons/en-pre-a1-u01-l02',
      ]),
    );
    expect(storage.entries()).toEqual({
      'fluengo-public-v1': [
        '/api/courses/en',
        '/api/lessons/en-pre-a1-u01-l01',
        '/api/lessons/en-pre-a1-u01-l02',
      ].sort(),
    });
  });

  it('curso do outro público não baixa nem guarda lição nem mostra Baixar unidade antes da decisão', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    vi.stubEnv('PROD', true);
    const storage = memoryCaches();
    vi.stubGlobal('caches', storage);
    const calls: string[] = [];
    vi.stubGlobal('fetch', apiMock({ onCall: (url) => calls.push(url) }));
    open('/curso/en-es');
    expect(
      await screen.findByRole('heading', { name: 'Este curso é para quem fala espanhol' }),
    ).toBeTruthy();
    expect(calls.some((url) => url.includes('/api/lessons/'))).toBe(false);
    expect(screen.queryByRole('button', { name: /Baixar unidade/ })).toBeNull();
    expect(storage.entries()).toEqual({ 'fluengo-public-v1': ['/api/courses/en-es'] });
  });

  it('história com prefixo de curso permitido mas de outro curso não é exibida', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/api/courses/en')) return json(details.en);
        if (url === '/api/stories/en-story-teste') return json({ story, version });
        return json({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
      }),
    );
    open('/historias/en-story-teste');
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeTruthy();
    expect(screen.queryByText('Oi!')).toBeNull();
  });
});

describe('sem conexão com curso em cache', () => {
  it('continua abrindo a trilha do curso que já foi carregado pelo cache público', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    const storage = memoryCaches();
    vi.stubGlobal('caches', storage);
    vi.stubGlobal('fetch', apiMock());
    open('/curso/en');
    expect(
      await screen.findByRole('heading', { level: 2, name: details.en.units[0]!.title }),
    ).toBeTruthy();
    expect(storage.entries()).toEqual({ 'fluengo-public-v1': ['/api/courses/en'] });
    expect(Object.keys(localStorage).some((key) => key.startsWith('fluengo.course.v1.'))).toBe(
      false,
    );
    cleanup();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    open('/curso/en');
    expect(
      await screen.findByRole('heading', { level: 2, name: details.en.units[0]!.title }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Você está sem conexão' })).toBeNull();
  });

  it('curso do outro público em cache continua bloqueado sem conexão', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    vi.stubGlobal('caches', memoryCaches());
    vi.stubGlobal('fetch', apiMock());
    open('/curso/en');
    expect(
      await screen.findByRole('heading', { level: 2, name: details.en.units[0]!.title }),
    ).toBeTruthy();
    cleanup();

    localStorage.setItem('fluengo.language', 'es-CO');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    open('/curso/en');
    expect(
      await screen.findByRole('heading', { name: 'Este curso es para quienes hablan portugués' }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('heading', { level: 2, name: details.en.units[0]!.title }),
    ).toBeNull();
  });

  it('sem conexão, lista de um público não é usada para o outro; mostra o aviso de sem rede', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    vi.stubGlobal('caches', memoryCaches());
    vi.stubGlobal('fetch', apiMock());
    open('/idiomas');
    expect(await screen.findByRole('link', { name: pretty('en') })).toBeTruthy();
    expect(screen.getByRole('link', { name: pretty('es-CO') })).toBeTruthy();
    cleanup();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    open('/idiomas');
    expect(await screen.findByRole('link', { name: pretty('en') })).toBeTruthy();
    fireEvent(
      window,
      new StorageEvent('storage', {
        key: 'fluengo.language',
        oldValue: 'pt-BR',
        newValue: 'es-CO',
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Você está sem conexão' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: pretty('en') })).toBeNull();
  });

  it('sem conexão, a lista de cada público que está guardada continua separada', async () => {
    localStorage.setItem('fluengo.language', 'pt-BR');
    vi.stubGlobal('caches', memoryCaches());
    vi.stubGlobal('fetch', apiMock());
    open('/idiomas');
    expect(await screen.findByRole('link', { name: pretty('en') })).toBeTruthy();
    expect(screen.getByRole('link', { name: pretty('es-CO') })).toBeTruthy();
    localStorage.setItem('fluengo.language', 'es-CO');
    fireEvent(
      window,
      new StorageEvent('storage', {
        key: 'fluengo.language',
        oldValue: 'pt-BR',
        newValue: 'es-CO',
      }),
    );
    expect(await screen.findByRole('link', { name: pretty('en-es') })).toBeTruthy();
    cleanup();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    open('/idiomas');
    expect(await screen.findByRole('link', { name: pretty('en-es') })).toBeTruthy();
    localStorage.setItem('fluengo.language', 'pt-BR');
    fireEvent(
      window,
      new StorageEvent('storage', {
        key: 'fluengo.language',
        oldValue: 'es-CO',
        newValue: 'pt-BR',
      }),
    );
    expect(await screen.findByRole('link', { name: pretty('en') })).toBeTruthy();
    expect(screen.queryByRole('link', { name: pretty('en-es') })).toBeNull();
  });
});
