// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChangePassword } from './ChangePassword.tsx';
import { AccountRequestError } from './errors.ts';
import { deferred } from './test-utils.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function setup(overrides: Partial<ComponentProps<typeof ChangePassword>> = {}) {
  const onChangePassword = overrides.onChangePassword ?? vi.fn().mockResolvedValue(undefined);
  const onSuccess = overrides.onSuccess ?? vi.fn();
  render(
    <ChangePassword {...overrides} onChangePassword={onChangePassword} onSuccess={onSuccess} />,
  );
  return { onChangePassword, onSuccess };
}

function fill(current = 'senhaatual1', next = 'senhanova12') {
  fireEvent.change(screen.getByLabelText('Senha atual'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: next } });
}

describe('ChangePassword', () => {
  it('usa autocomplete correto, permite mostrar as duas senhas e envia os dados', async () => {
    const onChangePassword = vi.fn().mockResolvedValue(undefined);
    const onSuccess = vi.fn();
    setup({ onChangePassword, onSuccess });

    const current = screen.getByLabelText('Senha atual') as HTMLInputElement;
    const next = screen.getByLabelText('Nova senha') as HTMLInputElement;
    expect(current.autocomplete).toBe('current-password');
    expect(next.autocomplete).toBe('new-password');
    expect(current.type).toBe('password');
    expect(next.type).toBe('password');

    const showCurrent = screen.getByRole('button', { name: 'Mostrar senha atual' });
    fireEvent.click(showCurrent);
    expect(current.type).toBe('text');
    expect(showCurrent.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(showCurrent);
    expect(current.type).toBe('password');

    const showNext = screen.getByRole('button', { name: 'Mostrar nova senha' });
    fireEvent.click(showNext);
    expect(next.type).toBe('text');
    expect(showNext.getAttribute('aria-pressed')).toBe('true');

    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    await waitFor(() =>
      expect(onChangePassword).toHaveBeenCalledWith({
        currentPassword: 'senhaatual1',
        newPassword: 'senhanova12',
      }),
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(current.value).toBe('');
    expect(next.value).toBe('');
    expect(screen.getByRole('status').textContent).toBe(
      'Senha alterada. Seus outros aparelhos foram desconectados.',
    );
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('valida os campos e foca o primeiro erro', async () => {
    const onChangePassword = vi.fn();
    setup({ onChangePassword });

    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    const current = screen.getByLabelText('Senha atual');
    const next = screen.getByLabelText('Nova senha');
    expect(current.getAttribute('aria-invalid')).toBe('true');
    expect(next.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Digite sua senha atual.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(current));
    expect(onChangePassword).not.toHaveBeenCalled();

    fireEvent.change(current, { target: { value: 'senhaatual1' } });
    fireEvent.change(next, { target: { value: 'curta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(next.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(next));
    expect(current.getAttribute('aria-invalid')).toBeNull();
  });

  it('trata senha atual incorreta no campo e foca a senha atual', async () => {
    const onChangePassword = vi
      .fn()
      .mockRejectedValue(new AccountRequestError('INVALID_CREDENTIALS'));
    setup({ onChangePassword });
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));

    const current = screen.getByLabelText('Senha atual');
    await waitFor(() => expect(current.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByText('Sua senha atual não confere.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(current));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('mapeia VALIDATION_FAILED do servidor nos campos', async () => {
    const onChangePassword = vi
      .fn()
      .mockRejectedValue(new AccountRequestError('VALIDATION_FAILED', { fields: ['newPassword'] }));
    setup({ onChangePassword });
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));

    const next = screen.getByLabelText('Nova senha');
    await waitFor(() => expect(next.getAttribute('aria-invalid')).toBe('true'));
    await waitFor(() => expect(document.activeElement).toBe(next));
  });

  it.each([
    [
      'muitas tentativas',
      new AccountRequestError('RATE_LIMITED', { retryAfterSeconds: 90 }),
      'Muitas tentativas. Tente de novo em 2 min.',
    ],
    [
      'sem conexão',
      new TypeError('Failed to fetch'),
      'Sem conexão. Confira a internet e tente de novo.',
    ],
    [
      'sessão expirada',
      new AccountRequestError('UNAUTHENTICATED'),
      'Sua sessão terminou. Entre de novo para continuar.',
    ],
    [
      'erro interno',
      { error: { code: 'INTERNAL_ERROR', message: 'Erro.' } },
      'Não foi possível concluir agora. Tente de novo.',
    ],
  ])('trata %s e foca o alerta', async (_name, error, message) => {
    const onChangePassword = vi.fn().mockRejectedValue(error);
    setup({ onChangePassword });
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar senha' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });

  it('impede envio duplo enquanto o pedido está pendente', async () => {
    const pending = deferred<void>();
    const onChangePassword = vi.fn(() => pending.promise);
    const onSuccess = vi.fn();
    setup({ onChangePassword, onSuccess });
    fill();
    const button = screen.getByRole('button', { name: 'Trocar senha' }) as HTMLButtonElement;
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onChangePassword).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe('Trocando senha...');
    pending.resolve();
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  });
});
