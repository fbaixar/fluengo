import { describe, expect, it, vi } from 'vitest';
import { ApiFailure, createApi } from './client.ts';

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
const failure = async (run: Promise<unknown>) =>
  run.then(
    () => undefined,
    (error: unknown) => error as ApiFailure,
  );

describe('cliente da API', () => {
  it('repassa o code, a mensagem e o Retry-After dos POST', async () => {
    const send = vi.fn(async () =>
      reply({ error: { code: 'RATE_LIMITED', message: 'Espere um pouco.' } }, 429, {
        'retry-after': '120',
      }),
    );
    const error = await failure(createApi(send).startPlacement({ course: 'en' }, 'guest'));
    expect(error).toBeInstanceOf(ApiFailure);
    expect(error).toMatchObject({
      code: 'RATE_LIMITED',
      retryAfterSeconds: 120,
      message: 'Espere um pouco.',
    });
  });

  it('envia a conta esperada nas escritas e distingue o visitante', async () => {
    const owners: string[] = [];
    const api = createApi(async (_input, init) => {
      owners.push(new Headers(init?.headers).get('x-fluengo-expected-user') ?? '');
      return reply({ error: { code: 'ACCOUNT_CHANGED', message: 'A conta mudou.' } }, 409);
    });
    const command = { eventId: 'id', occurredAt: 'agora', itemId: 'item' };
    for (const request of [
      () => api.buy(command, 'a'),
      () => api.feed(command, 'a'),
      () => api.wear({ ...command, category: 'chapeu' }, 'a'),
      () => api.fluiName({ ...command, name: 'Bia' }, 'a'),
      () => api.weeklyGoal({ course: 'en', days: 3 }, 'a'),
      () => api.startPlacement({ course: 'en' }, 'guest'),
    ]) {
      expect(await failure(request())).toMatchObject({ code: 'ACCOUNT_CHANGED' });
    }
    expect(owners).toEqual(['a', 'a', 'a', 'a', 'a', 'guest']);
  });
  it('manda corpo em JSON com o método do contrato e aceita resposta sem corpo', async () => {
    const send = vi.fn(async () => reply(undefined, 204));
    await createApi(send).deleteAccount({ password: 'segredo-123' }, 'u1');
    expect(send).toHaveBeenCalledWith(
      '/api/account',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ password: 'segredo-123' }),
        headers: { 'content-type': 'application/json', 'x-fluengo-expected-user': 'u1' },
      }),
    );
  });

  it('manda a query em GET', async () => {
    const send = vi.fn(async () => reply({ items: [] }));
    await createApi(send).reviewQueue('es-CO');
    expect(send).toHaveBeenCalledWith('/api/review?course=es-CO', expect.anything());
  });

  it('pede a lista de cursos pelo idioma de quem fala', async () => {
    const send = vi.fn(async () => reply({ courses: [] }));
    await createApi(send).courses('pt-BR');
    expect(send).toHaveBeenCalledWith('/api/courses?from=pt-BR', expect.anything());
    await createApi(send).courses();
    expect(send).toHaveBeenLastCalledWith('/api/courses', expect.anything());
  });

  it('pede sem cache HTTP para não confirmar a rede com resposta guardada', async () => {
    const send = vi.fn(async () => reply({ courses: [] }));
    await createApi(send).courses('pt-BR');
    expect(send).toHaveBeenCalledWith(
      '/api/courses?from=pt-BR',
      expect.objectContaining({ cache: 'no-store' }),
    );
  });

  it('separa falta de rede de resposta com erro', async () => {
    const offline = await failure(
      createApi(vi.fn(async () => Promise.reject(new TypeError('x')))).flui(),
    );
    expect(offline).toMatchObject({ kind: 'offline' });
    expect(offline!.code).toBeUndefined();
    const broken = await failure(createApi(vi.fn(async () => reply('<html>', 502))).flui());
    expect(broken).toMatchObject({ kind: 'server' });
  });
});
