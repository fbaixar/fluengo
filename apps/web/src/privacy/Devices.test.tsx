// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '../api/client.ts';
import { DevicesScreen } from './Devices.tsx';

const device = (id: string, platform: 'web' | 'android', current: boolean) => ({
  id,
  platform,
  appVersion: 'web',
  locale: 'pt-BR',
  firstSeenAt: '2026-12-01T10:00:00Z',
  lastSeenAt: '2026-12-27T10:00:00Z',
  current,
});
const here = device('11111111-1111-4111-8111-111111111111', 'web', true);
const phone = device('22222222-2222-4222-8222-222222222222', 'android', false);

function server() {
  const state = { list: [here, phone], fail: false };
  const removed: string[] = [];
  const send = vi.fn<typeof fetch>(async (url, init) => {
    if (state.fail) return new Response('{}', { status: 500 });
    if (init?.method === 'DELETE') {
      const id = String(url).split('/').at(-1)!;
      removed.push(id);
      state.list = state.list.filter((item) => item.id !== id);
      return new Response(null, { status: 204 });
    }
    return Response.json({ devices: state.list });
  });
  return { api: createApi(send), removed, state };
}

const rows = () => screen.findAllByRole('listitem');

afterEach(cleanup);

describe('aparelhos da conta', () => {
  it('lista os aparelhos e diz qual é este', async () => {
    render(<DevicesScreen api={server().api} onLeft={() => {}} />);
    const [first, second] = await rows();
    expect(within(first!).getByText('Navegador')).toBeTruthy();
    expect(within(first!).getByText('Este aparelho')).toBeTruthy();
    expect(within(second!).getByText('Celular Android')).toBeTruthy();
    expect(within(second!).queryByText('Este aparelho')).toBeNull();
  });

  it('desconectar outro pede confirmação e tira só ele', async () => {
    const { api, removed } = server();
    const left = vi.fn();
    render(<DevicesScreen api={api} onLeft={left} />);
    const [, second] = await rows();
    fireEvent.click(within(second!).getByRole('button', { name: /Desconectar/ }));
    expect(removed).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(async () => expect(await rows()).toHaveLength(1));
    expect(removed).toEqual([phone.id]);
    expect(left).not.toHaveBeenCalled();
  });

  it('desconectar este aparelho sai da conta aqui', async () => {
    const { api } = server();
    const left = vi.fn();
    render(<DevicesScreen api={api} onLeft={left} />);
    const [first] = await rows();
    fireEvent.click(within(first!).getByRole('button', { name: /Desconectar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(left).toHaveBeenCalledTimes(1));
  });

  it('falha avisa e nada some', async () => {
    const { api, state } = server();
    render(<DevicesScreen api={api} onLeft={() => {}} />);
    const [, second] = await rows();
    state.fail = true;
    fireEvent.click(within(second!).getByRole('button', { name: /Desconectar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(await rows()).toHaveLength(2);
  });
});
