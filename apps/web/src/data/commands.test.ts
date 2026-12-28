// Escritas da conta que não são eventos da fila: repetidas com o mesmo id até o servidor responder.
import { describe, expect, it, vi } from 'vitest';
import { ApiFailure, type Api } from '../api/client.ts';
import { createSync } from '../sync/index.ts';
import { memoryStorage } from '../testing/memory.ts';
import { accountSource, type Source } from './source.ts';

type Body = { eventId: string; occurredAt: string };
const lost = () => new ApiFailure('offline');

function account(storage = memoryStorage()) {
  const sent: Body[] = [];
  let failure: ApiFailure | undefined;
  const write = vi.fn(async (body: Body) => {
    sent.push(body);
    if (failure) throw failure;
    return {};
  });
  const api = { buy: write, feed: write, wear: write, fluiName: write } as unknown as Api;
  const sync = createSync({ storage, autoSync: false, locks: null });
  return {
    storage,
    sent,
    fail: (next: ApiFailure | undefined) => (failure = next),
    source: accountSource(api, sync, 'u1', storage),
  };
}

const actions: [string, (source: Source) => Promise<void>][] = [
  ['compra', (source) => source.buy('mirtilos')],
  ['comida', (source) => source.feed('mirtilos')],
  ['roupa', (source) => source.wear('chapeu', 'bone-caminhada')],
  ['nome', (source) => source.rename('Bia')],
];

describe.each(actions)('conta: %s sem resposta', (_, act) => {
  it('repete com o mesmo id e hora, também depois de recarregar, até responder', async () => {
    const first = account();
    first.fail(lost());
    await expect(act(first.source)).rejects.toThrow();
    await expect(act(first.source)).rejects.toThrow();

    const reloaded = account(first.storage);
    await act(reloaded.source);
    const all = [...first.sent, ...reloaded.sent];
    expect(all).toHaveLength(3);
    expect(all[1]).toEqual(all[0]);
    expect(all[2]).toEqual(all[0]);

    // Com resposta, o toque seguinte é uma ação nova.
    await act(reloaded.source);
    expect(reloaded.sent[1]!.eventId).not.toBe(all[0]!.eventId);
  });

  it('troca de conta preserva o pedido', async () => {
    const { source, sent, fail } = account();
    fail(new ApiFailure('server', { code: 'ACCOUNT_CHANGED' }));
    await expect(act(source)).rejects.toThrow();
    fail(undefined);
    await act(source);
    expect(sent[1]).toEqual(sent[0]);
  });
  it('erro 500 também não é resposta', async () => {
    const { source, sent, fail } = account();
    fail(new ApiFailure('server', { code: 'INTERNAL_ERROR' }));
    await expect(act(source)).rejects.toThrow();
    fail(undefined);
    await act(source);
    expect(sent[1]).toEqual(sent[0]);
  });

  it('recusa do servidor é resposta: o próximo toque é novo', async () => {
    const { source, sent, fail } = account();
    fail(new ApiFailure('server', { code: 'INSUFFICIENT_SEEDS' }));
    await expect(act(source)).rejects.toThrow();
    fail(undefined);
    await act(source);
    expect(sent[1]!.eventId).not.toBe(sent[0]!.eventId);
  });
});

it('trocar de ideia na roupa ou no nome não reaproveita o pedido antigo', async () => {
  const { source, sent, fail } = account();
  fail(lost());
  await expect(source.wear('chapeu', 'a')).rejects.toThrow();
  fail(undefined);
  await source.wear('chapeu', 'b');
  await source.wear('chapeu', 'a');
  expect(new Set(sent.map((body) => body.eventId)).size).toBe(3);
});

it('comprar de novo depois de uma comida sem resposta não faz o próximo toque repetir a antiga', async () => {
  const { source, sent, fail } = account();
  fail(lost());
  await expect(source.feed('mirtilos')).rejects.toThrow();
  fail(undefined);
  // A porção sumiu da tela e a pessoa compra outra: ela já viu o estado de depois.
  await source.buy('mirtilos');
  await source.feed('mirtilos');
  expect(sent[2]!.eventId).not.toBe(sent[0]!.eventId);
});
