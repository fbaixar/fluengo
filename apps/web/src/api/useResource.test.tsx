// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useResource } from './useResource.ts';

afterEach(cleanup);

/** Cada busca fica esperando até o teste responder. */
function asks() {
  const waiting: ((value: string) => void)[] = [];
  const load = () => new Promise<string>((resolve) => waiting.push(resolve));
  const reply = (index: number, value: string) => act(async () => waiting[index]!(value));
  return { load, reply };
}

it('atualização pedida para a tela anterior não deixa a nova presa em carregando', async () => {
  const { load, reply } = asks();
  const view = renderHook(({ id }) => useResource(id, load), { initialProps: { id: 'en' } });
  await reply(0, 'inglês');
  act(() => void view.result.current.refresh());
  view.rerender({ id: 'es-CO' });
  await reply(2, 'espanhol');
  await reply(1, 'inglês atrasado');
  await waitFor(() =>
    expect(view.result.current.resource).toEqual({ status: 'ready', data: 'espanhol' }),
  );
});

it('de duas atualizações, vale a mais nova', async () => {
  const { load, reply } = asks();
  const view = renderHook(() => useResource('en', load));
  await reply(0, 'antes');
  act(() => void view.result.current.refresh());
  act(() => void view.result.current.refresh());
  await reply(2, 'nova');
  await reply(1, 'velha');
  expect(view.result.current.resource).toEqual({ status: 'ready', data: 'nova' });
});
