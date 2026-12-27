// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeleteAccount } from './DeleteAccount.tsx';
import { AccountRequestError } from './errors.ts';
import { deferred } from './test-utils.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function setup(overrides: Partial<ComponentProps<typeof DeleteAccount>> = {}) {
  const onDelete = overrides.onDelete ?? vi.fn().mockResolvedValue(undefined);
  const onDeleted = overrides.onDeleted ?? vi.fn();
  render(<DeleteAccount {...overrides} onDelete={onDelete} onDeleted={onDeleted} />);
  return { onDelete, onDeleted };
}

function fill(password = 'senhaatual1', confirm = true) {
  fireEvent.change(screen.getByLabelText('Senha atual'), { target: { value: password } });
  if (confirm) {
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Entendo que minha conta e meu progresso serão apagados para sempre/i,
      }),
    );
  }
}

describe('DeleteAccount', () => {
  it('mostra aviso claro, autocomplete e permite mostrar a senha', () => {
    setup();
    expect(screen.getByText(/Esta ação é permanente/i)).toBeTruthy();
    expect(screen.getByText(/não poderão ser recuperados/i)).toBeTruthy();
    const password = screen.getByLabelText('Senha atual') as HTMLInputElement;
    expect(password.autocomplete).toBe('current-password');
    const show = screen.getByRole('button', { name: 'Mostrar senha atual' });
    fireEvent.click(show);
    expect(password.type).toBe('text');
    expect(show.getAttribute('aria-pressed')).toBe('true');
    const checkbox = screen.getByRole('checkbox', {
      name: /Entendo que minha conta e meu progresso serão apagados para sempre/i,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
  });

  it('exige senha e confirmação, focando o primeiro erro', async () => {
    const onDelete = vi.fn();
    setup({ onDelete });

    fireEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));
    const password = screen.getByLabelText('Senha atual');
    const confirm = screen.getByRole('checkbox', {
      name: /Entendo que minha conta e meu progresso serão apagados para sempre/i,
    });
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(confirm.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Digite sua senha para confirmar.')).toBeTruthy();
    expect(
      screen.getByText('Marque a caixa para confirmar que quer excluir a conta.'),
    ).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(password));
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.change(password, { target: { value: 'senhaatual1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));
    expect(password.getAttribute('aria-invalid')).toBeNull();
    expect(confirm.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(confirm));
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('exclui com senha e confirmação, limpa o campo e avisa o sucesso', async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onDeleted = vi.fn();
    setup({ onDelete, onDeleted });
    fill('senhaatual1', true);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));

    await waitFor(() => expect(onDelete).toHaveBeenCalledWith({ password: 'senhaatual1' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('heading', { name: 'Conta excluída' })).toBeTruthy();
    expect(screen.getByText('Sua conta e seu progresso foram excluídos.')).toBeTruthy();
    expect(screen.queryByLabelText('Senha atual')).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('trata senha incorreta no campo e foca a senha', async () => {
    const onDelete = vi.fn().mockRejectedValue(new AccountRequestError('INVALID_CREDENTIALS'));
    setup({ onDelete });
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));

    const password = screen.getByLabelText('Senha atual');
    await waitFor(() => expect(password.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByText('Sua senha não confere.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(password));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('mapeia VALIDATION_FAILED do servidor no campo de senha', async () => {
    const onDelete = vi
      .fn()
      .mockRejectedValue(new AccountRequestError('VALIDATION_FAILED', { fields: ['password'] }));
    setup({ onDelete });
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));

    const password = screen.getByLabelText('Senha atual');
    await waitFor(() => expect(password.getAttribute('aria-invalid')).toBe('true'));
    await waitFor(() => expect(document.activeElement).toBe(password));
  });

  it.each([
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
    const onDelete = vi.fn().mockRejectedValue(error);
    setup({ onDelete });
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });

  it('impede exclusão dupla enquanto o pedido está pendente', async () => {
    const pending = deferred<void>();
    const onDelete = vi.fn(() => pending.promise);
    const onDeleted = vi.fn();
    setup({ onDelete, onDeleted });
    fill();
    const button = screen.getByRole('button', {
      name: 'Excluir minha conta',
    }) as HTMLButtonElement;
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe('Excluindo conta...');
    pending.resolve();
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  });
});
