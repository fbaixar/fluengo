// @vitest-environment jsdom
import { accountExportResponseSchema } from '@fluengo/contracts';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountRequestError } from './errors.ts';
import { downloadAccountExport, ExportData } from './ExportData.tsx';
import { deferred, exported } from './test-utils.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function setup(overrides: Partial<ComponentProps<typeof ExportData>> = {}) {
  const onExport = overrides.onExport ?? vi.fn().mockResolvedValue(exported);
  const download = overrides.download ?? vi.fn();
  render(<ExportData {...overrides} onExport={onExport} download={download} />);
  return { onExport, download };
}

describe('ExportData', () => {
  it('exporta, entrega os dados ao download e mostra status', async () => {
    const onExport = vi.fn().mockResolvedValue(exported);
    const download = vi.fn();
    setup({ onExport, download });
    fireEvent.click(screen.getByRole('button', { name: 'Baixar meus dados' }));

    await waitFor(() => expect(onExport).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(download).toHaveBeenCalledWith(exported));
    expect((await screen.findByRole('status')).textContent).toBe(
      'Seus dados foram preparados e o download começou.',
    );
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('desabilita o botão e impede pedido duplo', async () => {
    const pending = deferred<typeof exported>();
    const onExport = vi.fn(() => pending.promise);
    const download = vi.fn();
    setup({ onExport, download });
    const button = screen.getByRole('button', { name: 'Baixar meus dados' }) as HTMLButtonElement;
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe('Preparando download...');
    pending.resolve(exported);
    await waitFor(() => expect(download).toHaveBeenCalledWith(exported));
  });

  it.each([
    [
      'sessão expirada',
      new AccountRequestError('UNAUTHENTICATED'),
      'Sua sessão terminou. Entre de novo para continuar.',
    ],
    [
      'muitas tentativas',
      new AccountRequestError('RATE_LIMITED', { retryAfterSeconds: 30 }),
      'Muitas tentativas. Tente de novo em 30 s.',
    ],
    [
      'sem conexão',
      new TypeError('Failed to fetch'),
      'Sem conexão. Confira a internet e tente de novo.',
    ],
    [
      'erro do contrato',
      { error: { code: 'INTERNAL_ERROR', message: 'Erro.' } },
      'Não foi possível concluir agora. Tente de novo.',
    ],
  ])('trata %s, foca o alerta e não baixa nada', async (_name, error, message) => {
    const download = vi.fn();
    setup({ onExport: vi.fn().mockRejectedValue(error), download });
    fireEvent.click(screen.getByRole('button', { name: 'Baixar meus dados' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(download).not.toHaveBeenCalled();
  });

  it('avisa quando o download local falha', async () => {
    const download = vi.fn(() => {
      throw new Error('sem espaço');
    });
    setup({ download });
    fireEvent.click(screen.getByRole('button', { name: 'Baixar meus dados' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Não foi possível preparar o download. Tente de novo.');
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });

  it('baixa um JSON com o nome datado e revoga o endereço temporário', async () => {
    const data = accountExportResponseSchema.parse(exported);
    let blob: Blob | undefined;
    const create = vi.fn((value: Blob) => {
      blob = value;
      return 'blob:fluengo';
    });
    const revoke = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      value: create,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revoke,
      configurable: true,
      writable: true,
    });
    let clickedDownload = '';
    let clickedHref: string | null = null;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clickedDownload = this.download;
      clickedHref = this.getAttribute('href');
    });

    try {
      downloadAccountExport(data);
      expect(click).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledTimes(1);
      expect(blob?.type).toBe('application/json');
      expect(clickedDownload).toBe('fluengo-dados-2026-12-27.json');
      expect(clickedHref).toBe('blob:fluengo');
      expect(revoke).toHaveBeenCalledWith('blob:fluengo');
      expect(document.querySelector('a')).toBeNull();
    } finally {
      Object.defineProperty(URL, 'createObjectURL', {
        value: originalCreate,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: originalRevoke,
        configurable: true,
        writable: true,
      });
    }
  });
});
