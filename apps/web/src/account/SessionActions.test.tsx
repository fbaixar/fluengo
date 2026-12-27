// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountRequestError } from './errors.ts';
import { SessionActions } from './SessionActions.tsx';
import { deferred } from './test-utils.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function setup(overrides: Partial<ComponentProps<typeof SessionActions>> = {}) {
  const onLogout = overrides.onLogout ?? vi.fn().mockResolvedValue(undefined);
  const onLogoutAll = overrides.onLogoutAll ?? vi.fn().mockResolvedValue(undefined);
  const onSignedOut = overrides.onSignedOut ?? vi.fn();
  render(
    <SessionActions
      {...overrides}
      onLogout={onLogout}
      onLogoutAll={onLogoutAll}
      onSignedOut={onSignedOut}
    />,
  );
  return { onLogout, onLogoutAll, onSignedOut };
}

describe('SessionActions', () => {
  it('sai só deste aparelho e chama o retorno', async () => {
    const { onLogout, onLogoutAll, onSignedOut } = setup();
    const button = screen.getByRole('button', { name: 'Sair' }) as HTMLButtonElement;
    fireEvent.click(button);
    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(onLogoutAll).not.toHaveBeenCalled();
    await waitFor(() => expect(onSignedOut).toHaveBeenCalledWith('current'));
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Você saiu da conta.');
    expect(button.disabled).toBe(false);
  });

  it('sai de todos os aparelhos e chama o retorno', async () => {
    const { onLogout, onLogoutAll, onSignedOut } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Sair de todos os aparelhos' }));
    await waitFor(() => expect(onLogoutAll).toHaveBeenCalledTimes(1));
    expect(onLogout).not.toHaveBeenCalled();
    await waitFor(() => expect(onSignedOut).toHaveBeenCalledWith('all'));
    expect((await screen.findByRole('status')).textContent).toBe(
      'Você saiu de todos os aparelhos.',
    );
  });

  it('desabilita as duas ações e impede clique duplo enquanto sai', async () => {
    const pending = deferred<void>();
    const onLogout = vi.fn(() => pending.promise);
    const onLogoutAll = vi.fn();
    const onSignedOut = vi.fn();
    setup({ onLogout, onLogoutAll, onSignedOut });
    const current = screen.getByRole('button', { name: 'Sair' }) as HTMLButtonElement;
    const all = screen.getByRole('button', {
      name: 'Sair de todos os aparelhos',
    }) as HTMLButtonElement;

    fireEvent.click(current);
    fireEvent.click(current);
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(current.disabled).toBe(true);
    expect(all.disabled).toBe(true);
    expect(current.textContent).toBe('Saindo...');

    fireEvent.click(all);
    expect(onLogoutAll).not.toHaveBeenCalled();
    pending.resolve();
    await waitFor(() => expect(onSignedOut).toHaveBeenCalledWith('current'));
    await waitFor(() => expect(current.disabled).toBe(false));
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
      'erro interno',
      new AccountRequestError('INTERNAL_ERROR'),
      'Não foi possível concluir agora. Tente de novo.',
    ],
  ])(
    'trata %s ao sair de todos, foca o alerta e permite tentar de novo',
    async (_name, error, message) => {
      const onLogoutAll = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined);
      const onSignedOut = vi.fn();
      setup({ onLogoutAll, onSignedOut });
      fireEvent.click(screen.getByRole('button', { name: 'Sair de todos os aparelhos' }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe(message);
      await waitFor(() => expect(document.activeElement).toBe(alert));
      expect(onSignedOut).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Sair de todos os aparelhos' }));
      await waitFor(() => expect(onLogoutAll).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(onSignedOut).toHaveBeenCalledWith('all'));
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it('não grava nada no aparelho', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    await screen.findByRole('status');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
