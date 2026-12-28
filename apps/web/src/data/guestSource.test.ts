// O visitante usa as mesmas rotas e o mesmo envio das contas, com o aparelho dele.
import { expectedUserHeader, visitHeader } from '@fluengo/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createApi, type Visitor } from '../api/client.ts';
import { createGuestStore } from '../storage/guest.ts';
import { createSync } from '../sync/index.ts';
import { memoryStorage } from '../testing/memory.ts';
import { guestSource } from './source.ts';

const V1 = '11111111-1111-4111-8111-111111111111';
const V2 = '22222222-2222-4222-8222-222222222222';
const flui = {
  xp: 0,
  seeds: 0,
  stage: 'ovo',
  name: null,
  displayName: 'Meu-Flui',
  affection: 0,
  reactions: [],
  owned: [],
  food: {},
  wearing: {},
};

function visitor() {
  const state = { visit: V1 as string | null };
  const device = {
    visit: () => state.visit,
    ready: vi.fn(async () => true),
    renew: vi.fn(async () => {
      state.visit = V2;
      return true;
    }),
    recover: vi.fn(async () => true),
  } satisfies Visitor;
  return { state, device };
}

interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

function setup(answer: (call: Call, n: number) => Response) {
  const calls: Call[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = {
      method: init?.method ?? 'GET',
      url: String(input),
      headers: init?.headers as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    return answer(call, calls.length);
  }) as typeof fetch;
  const { device, state } = visitor();
  const refused = vi.fn();
  const storage = memoryStorage();
  const guest = createGuestStore(storage);
  const sync = createSync({ storage, guestStore: guest, autoSync: false, locks: null, send });
  sync.setAccount(null);
  const api = createApi(send, device, refused);
  const source = guestSource(api, sync, device, storage);
  return { calls, device, state, refused, source, sync, guest };
}

const failure = (status: number, code: string) =>
  Response.json({ error: { code, message: code } }, { status });

describe('visitante: progresso no servidor', () => {
  it('lê como guest, sem visita, depois de o registro responder', async () => {
    const { calls, device, source } = setup(() => Response.json(flui));
    expect((await source.flui()).stage).toBe('ovo');
    expect(device.ready).toHaveBeenCalled();
    expect(calls[0]!.headers[expectedUserHeader]).toBe('guest');
    expect(calls[0]!.headers[visitHeader]).toBeUndefined();
  });

  it('grava como guest com a visita no cabeçalho, e não no corpo', async () => {
    const { calls, source } = setup(() => Response.json(flui));
    await source.rename('Bia');
    expect(calls[0]!.headers).toMatchObject({ [expectedUserHeader]: 'guest', [visitHeader]: V1 });
    expect(Object.keys(calls[0]!.body as object).sort()).toEqual(['eventId', 'name', 'occurredAt']);
  });

  it('comando sem resposta é repetido com o mesmo eventId na mesma visita', async () => {
    const { calls, source } = setup((_call, n) =>
      n === 1 ? new Response('{}', { status: 500 }) : Response.json(flui),
    );
    await expect(source.feed('mirtilos')).rejects.toThrow();
    await source.feed('mirtilos');
    expect(calls[1]!.body).toEqual(calls[0]!.body);
    expect(calls[1]!.headers[visitHeader]).toBe(V1);
  });

  it('em visita nova o comando é outro, não o da visita anterior', async () => {
    const { calls, state, source } = setup((_call, n) =>
      n === 1 ? new Response('{}', { status: 500 }) : Response.json(flui),
    );
    await expect(source.feed('mirtilos')).rejects.toThrow();
    state.visit = V2;
    await source.feed('mirtilos');
    expect((calls[1]!.body as { eventId: string }).eventId).not.toBe(
      (calls[0]!.body as { eventId: string }).eventId,
    );
  });

  it('401 registra de novo uma vez e não entra em laço', async () => {
    const { calls, device, source } = setup(() => failure(401, 'UNAUTHENTICATED'));
    await expect(source.flui()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(device.recover).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(2);
  });

  it('409 registra de novo, avisa e não repete o pedido com outra visita', async () => {
    const { calls, device, refused, source } = setup(() => failure(409, 'ACCOUNT_CHANGED'));
    await expect(source.rename('Bia')).rejects.toMatchObject({ code: 'ACCOUNT_CHANGED' });
    expect(calls).toHaveLength(1);
    expect(device.renew).toHaveBeenCalledTimes(1);
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('lição, resposta e história entram na fila do aparelho com a mesma API das contas', async () => {
    const { source, sync, guest } = setup(() => Response.json({}));
    source.recordAnswer({
      lessonId: 'l',
      lessonVersion: 'a'.repeat(64),
      stepId: 's01',
      answer: { type: 'type', text: 'hello' },
    });
    expect(source.completeLesson({ lessonId: 'l', lessonVersion: 'a'.repeat(64) })).toEqual({
      saved: true,
    });
    await source.completeStory({
      eventId: crypto.randomUUID(),
      course: 'en',
      storyId: 'en-story-1',
      occurredAt: new Date().toISOString(),
    });
    expect(sync.getState().pending).toBe(3);
    expect(guest.unsent()).toBe(3);
  });

  it('nada sai em nome do visitante depois que o navegador passou a uma conta', async () => {
    const storage = memoryStorage();
    const send = vi.fn() as unknown as typeof fetch;
    const { device } = visitor();
    const sync = createSync({ storage, autoSync: false, locks: null, send });
    const source = guestSource(createApi(send, device), sync, device, storage, () => false);
    await expect(source.rename('Bia')).rejects.toThrow();
    await expect(source.buy('x')).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
});
