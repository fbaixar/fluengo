// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Api } from '../api/client.ts';
import { ReviewSession } from '../review/ReviewSession.tsx';
import { createGuestStore } from '../storage/guest.ts';
import { createSync } from '../sync/index.ts';
import { memoryStorage } from '../testing/memory.ts';
import { accountSource, type Source } from './source.ts';

const item = (itemId: string, target: string) => ({
  itemId,
  vocabularyId: itemId,
  target,
  pt: target,
  dueOn: '2026-03-01',
});

/** O mesmo aparelho em várias visitas: `load()` é recarregar a página. */
function device() {
  const storage = memoryStorage();
  const net = { status: 429 };
  const eventIds: string[] = [];
  const clock = { skip: 0 };
  const api = {
    // O servidor ainda não recebeu a resposta: o item continua vencido.
    reviewQueue: async (course: string) => ({
      items: course === 'en' ? [item('a', 'Apple'), item('b', 'Bread')] : [item('a', 'Arepa')],
    }),
  } as unknown as Api;
  function load() {
    const sync = createSync({
      storage,
      guestStore: createGuestStore(storage),
      autoSync: false,
      locks: null,
      lockSettleMs: 0,
      now: () => Date.now() + clock.skip,
      send: async (url, init) => {
        if (String(url).endsWith('/session'))
          return Response.json({ user: { id: 'u1', email: 'voce@example.com', role: 'user' } });
        const { events } = JSON.parse(String(init!.body)) as { events: { eventId: string }[] };
        eventIds.push(...events.map((event) => event.eventId));
        if (net.status === 429)
          return new Response('{}', { status: 429, headers: { 'retry-after': '3600' } });
        return Response.json({
          results: events.map(({ eventId }) => ({ eventId, status: 'applied' })),
        });
      },
    });
    sync.setAccount('u1');
    return { sync, source: accountSource(api, sync, 'u1', storage) };
  }
  /** Passa a espera pedida pelo 429 e o servidor volta a aceitar. */
  const recover = () => {
    clock.skip = 3_600_001;
    net.status = 200;
  };
  return { load, recover, eventIds };
}

const ids = async (source: Source, course: 'en' | 'es-CO' = 'en') =>
  (await source.reviewQueue(course)).map((entry) => entry.itemId);

/** Responde o primeiro item da fila como a tela faz, com o envio recusado por 429. */
async function answer(source: Source, items: Awaited<ReturnType<Source['reviewQueue']>>) {
  render(
    <ReviewSession
      items={items}
      online
      onSubmit={source.submitReview}
      onHold={source.holdReview}
      onSettled={() => {}}
    />,
  );
  fireEvent.change(screen.getByRole('textbox'), { target: { value: items[0]!.target } });
  fireEvent.click(screen.getByRole('button', { name: 'Conferir' }));
  await screen.findByText(/Sua resposta está guardada/);
  cleanup();
}

afterEach(cleanup);

describe('revisão com conta: resposta guardada e ainda não enviada', () => {
  it('sair e voltar durante a espera do 429 não oferece o item de novo', async () => {
    const { load, eventIds, recover } = device();
    const { source, sync } = load();
    await answer(source, await source.reviewQueue('en'));
    expect(sync.getState().retryAt).toBeGreaterThan(Date.now());

    expect(await ids(source)).toEqual(['b']);
    expect(sync.getState().pending).toBe(1);

    recover();
    await sync.flush();
    expect(sync.getState().pending).toBe(0);
    expect(eventIds).toHaveLength(2);
    expect(new Set(eventIds).size).toBe(1);
  });

  it('recarregar a página não oferece o item de novo', async () => {
    const { load } = device();
    const first = load().source;
    await answer(first, await first.reviewQueue('en'));
    expect(await ids(load().source)).toEqual(['b']);
  });

  it('trocar de curso não esconde o item do outro, e a volta continua sem o respondido', async () => {
    const { load } = device();
    const { source } = load();
    await answer(source, await source.reviewQueue('en'));
    expect(await ids(source, 'es-CO')).toEqual(['a']);
    expect(await ids(source, 'en')).toEqual(['b']);
  });

  it('depois de enviada, o que o servidor mandar volta a valer', async () => {
    const { load, recover } = device();
    const { source, sync } = load();
    await answer(source, await source.reviewQueue('en'));
    recover();
    await sync.flush();
    await waitFor(() => expect(sync.getState().pending).toBe(0));
    expect(await ids(source)).toEqual(['a', 'b']);
  });

  it('fila pedida antes de trocar de conta não devolve o envio a quem saiu', async () => {
    const storage = memoryStorage();
    const sync = createSync({ storage, autoSync: false, locks: null });
    sync.setAccount('u1');
    let owner = 'u1';
    let answer: (queue: { items: [] }) => void = () => {};
    const api = { reviewQueue: () => new Promise((resolve) => (answer = resolve)) };
    const source = accountSource(api as unknown as Api, sync, 'u1', storage, () => owner === 'u1');
    const asked = source.reviewQueue('en');
    owner = 'u2';
    sync.setAccount('u2');
    const accounts: (string | null)[] = [];
    const { setAccount } = sync;
    sync.setAccount = (id) => (accounts.push(id), setAccount(id));
    answer({ items: [] });
    await expect(asked).rejects.toThrow();
    expect(accounts).toEqual([]);
  });

  it('resposta recusada pelo aparelho e presa na memória também não se repete', async () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError');
    };
    const sync = createSync({ storage, autoSync: false, locks: null });
    sync.setAccount('u1');
    const api = { reviewQueue: async () => ({ items: [item('a', 'Apple')] }) };
    const source = accountSource(api as unknown as Api, sync, 'u1', storage);
    await source.reviewQueue('en');
    expect(() =>
      source.holdReview({
        eventId: crypto.randomUUID(),
        itemId: 'a',
        text: 'apple',
        occurredAt: '2026-03-01T12:00:00.000Z',
      }),
    ).toThrow();
    expect(await ids(source)).toEqual([]);
  });
});
