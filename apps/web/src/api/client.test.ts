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
    const error = await failure(createApi(send).startPlacement({ course: 'en' }));
    expect(error).toBeInstanceOf(ApiFailure);
    expect(error).toMatchObject({
      code: 'RATE_LIMITED',
      retryAfterSeconds: 120,
      message: 'Espere um pouco.',
    });
  });

  it('manda corpo em JSON com o método do contrato e aceita resposta sem corpo', async () => {
    const send = vi.fn(async () => reply(undefined, 204));
    await createApi(send).deleteAccount({ password: 'segredo-123' });
    expect(send).toHaveBeenCalledWith(
      '/api/account',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ password: 'segredo-123' }),
        headers: { 'content-type': 'application/json' },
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
