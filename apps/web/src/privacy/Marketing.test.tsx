// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApi } from '../api/client.ts';
import { Marketing } from './Marketing.tsx';

beforeEach(() => localStorage.setItem('fluengo-locale', 'pt-BR'));
afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('desmarcar as novidades salva na hora; se falhar, a caixa não mente', async () => {
  const puts: unknown[] = [];
  let down = false;
  const choice = { granted: true, textVersion: '2026-12-30', decidedAt: '2026-12-30T10:00:00Z' };
  const send = vi.fn<typeof fetch>(async (_url, init) => {
    if (init?.method !== 'PUT') return new Response(JSON.stringify(choice));
    if (down) throw new TypeError('rede');
    puts.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ ...choice, granted: false }));
  });
  render(<Marketing owner="u1" api={createApi(send)} />);
  const box = await screen.findByRole<HTMLInputElement>('checkbox');
  expect(box.checked).toBe(true);
  // Outra aba pode ter trocado de conta: a leitura também diz de quem é a tela.
  expect(send.mock.calls[0]![1]?.headers).toMatchObject({ 'x-fluengo-expected-user': 'u1' });
  fireEvent.click(box);
  await screen.findByRole('status');
  expect(puts).toEqual([{ granted: false, textVersion: '2026-12-30' }]);
  expect(box.checked).toBe(false);
  down = true;
  fireEvent.click(box);
  await screen.findByRole('alert');
  expect(box.checked).toBe(false);
});
