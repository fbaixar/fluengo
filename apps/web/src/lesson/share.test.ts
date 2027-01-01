// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { sendCard, stats } from './share.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('omite dados ausentes e mantém zeros reais', () => {
  expect(stats(undefined, undefined)).toEqual([]);
  expect(stats(0, 0)).toEqual([
    ['0', 'XP'],
    ['0%', 'acertos'],
  ]);
});

const file = new File(['png'], 'fluengo.png', { type: 'image/png' });
it('compartilha o PNG e o endereço e respeita o cancelamento', async () => {
  const share = vi.fn().mockRejectedValue(new DOMException('', 'AbortError'));
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.stubGlobal('navigator', { share, canShare: () => true });
  await sendCard(file);
  expect(share).toHaveBeenCalledWith({
    files: [file],
    text: expect.stringContaining('https://fluengo.org'),
  });
  expect(click).not.toHaveBeenCalled();
});
it('baixa quando o navegador não aceita arquivos', async () => {
  vi.stubGlobal('navigator', { share: vi.fn(), canShare: () => false });
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL: vi.fn() });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await sendCard(file);
  expect(click.mock.instances[0]).toMatchObject({ download: file.name, href: 'blob:test' });
});

it('mostra a sequ?ncia primeiro', () => {
  expect(stats(5, 100, 1)[0]).toEqual(['1', 'dia seguido']);
  expect(stats(5, 100, 2)[0]).toEqual(['2', 'dias seguidos']);
});
