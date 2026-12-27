import { describe, expect, it, vi } from 'vitest';
import { courseDetail, lessonResponse } from '../testing/lesson.ts';
import { createApi } from './client.ts';

const reply = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

const courses = [courseDetail.course];

describe('cliente da API', () => {
  it('pede pelo prefixo /api e devolve a resposta validada', async () => {
    const send = reply({ courses });
    await expect(createApi(send).courses()).resolves.toEqual({ courses });
    expect(send).toHaveBeenCalledWith('/api/courses', expect.anything());
  });

  it('monta o caminho com o identificador escapado', async () => {
    const send = reply(lessonResponse);
    await createApi(send).lesson('a/b');
    expect(send).toHaveBeenCalledWith('/api/lessons/a%2Fb', expect.anything());
  });

  it('recusa resposta fora do contrato', async () => {
    await expect(createApi(reply({ courses: [{ id: 'fr' }] })).courses()).rejects.toMatchObject({
      kind: 'invalid',
    });
  });

  it('distingue não encontrado, erro do servidor e sem conexão', async () => {
    await expect(createApi(reply({}, 404)).course('en')).rejects.toMatchObject({
      kind: 'not-found',
    });
    await expect(createApi(reply({}, 500)).course('en')).rejects.toMatchObject({ kind: 'server' });
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(createApi(offline).courses()).rejects.toMatchObject({ kind: 'offline' });
  });
});
