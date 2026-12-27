// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountRequestError } from './errors.ts';
import { Login } from './Login.tsx';
import { deferred, session } from './test-utils.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function fillForm(email = 'ana@example.com', password = 'segredo123') {
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: password } });
}

describe('Login', () => {
  it('usa autocomplete correto, mostra e oculta a senha e envia os dados', async () => {
    const onLogin = vi.fn().mockResolvedValue(session);
    const onSuccess = vi.fn();
    render(<Login onLogin={onLogin} onSuccess={onSuccess} client="android" />);

    const email = screen.getByLabelText('E-mail') as HTMLInputElement;
    const password = screen.getByLabelText('Senha') as HTMLInputElement;
    expect(email.autocomplete).toBe('email');
    expect(password.autocomplete).toBe('current-password');
    expect(password.type).toBe('password');

    const show = screen.getByRole('button', { name: 'Mostrar senha' });
    fireEvent.click(show);
    expect(password.type).toBe('text');
    expect(show.getAttribute('aria-pressed')).toBe('true');
    const hide = screen.getByRole('button', { name: 'Ocultar senha' });
    fireEvent.click(hide);
    expect(password.type).toBe('password');
    expect(hide.getAttribute('aria-pressed')).toBe('false');

    fireEvent.change(email, { target: { value: '  ana@example.com  ' } });
    fireEvent.change(password, { target: { value: 'segredo123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() =>
      expect(onLogin).toHaveBeenCalledWith({
        email: 'ana@example.com',
        password: 'segredo123',
        client: 'android',
      }),
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(session));
    expect(password.value).toBe('');
    expect(screen.getByRole('status').textContent).toBe('Você entrou na sua conta.');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('valida campos vazios e foca o primeiro erro', async () => {
    const onLogin = vi.fn();
    render(<Login onLogin={onLogin} />);

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    const email = screen.getByLabelText('E-mail');
    const password = screen.getByLabelText('Senha');
    expect(onLogin).not.toHaveBeenCalled();
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Digite um e-mail válido.')).toBeTruthy();
    expect(password.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(email));

    fireEvent.change(email, { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Digite sua senha.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(password));
  });

  it.each([
    [
      'credenciais inválidas',
      new AccountRequestError('INVALID_CREDENTIALS'),
      'E-mail ou senha não conferem.',
    ],
    [
      'excesso de tentativas',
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
      { error: { code: 'INTERNAL_ERROR', message: 'Erro interno.' } },
      'Não foi possível concluir agora. Tente de novo.',
    ],
    [
      'sessão expirada',
      new AccountRequestError('UNAUTHENTICATED'),
      'Sua sessão terminou. Entre de novo para continuar.',
    ],
  ])('trata %s e foca o alerta', async (_name, error, message) => {
    const onLogin = vi.fn().mockRejectedValue(error);
    render(<Login onLogin={onLogin} />);
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(screen.queryByText(/não existe|não cadastrad|não encontrad/i)).toBeNull();
  });

  it('mapeia VALIDATION_FAILED nos campos do contrato e foca o primeiro', async () => {
    const onLogin = vi
      .fn()
      .mockRejectedValueOnce(
        new AccountRequestError('VALIDATION_FAILED', { fields: ['password', 'email'] }),
      )
      .mockRejectedValueOnce(new AccountRequestError('VALIDATION_FAILED', { fields: ['outro'] }));
    render(<Login onLogin={onLogin} />);

    fillForm();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    const email = screen.getByLabelText('E-mail');
    const password = screen.getByLabelText('Senha');
    await waitFor(() => expect(email.getAttribute('aria-invalid')).toBe('true'));
    expect(password.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(email));

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Confira os dados e tente de novo.');
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });

  it('impede envio duplo enquanto o pedido está pendente', async () => {
    const pending = deferred<typeof session>();
    const onLogin = vi.fn(() => pending.promise);
    const onSuccess = vi.fn();
    render(<Login onLogin={onLogin} onSuccess={onSuccess} />);
    fillForm();

    const button = screen.getByRole('button', { name: 'Entrar' }) as HTMLButtonElement;
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.submit(button.form!);

    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Entrando...' })).toBe(button);
    expect(button.disabled).toBe(true);

    pending.resolve(session);
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  it('chama a navegação para cadastro e recuperação', () => {
    const onNavigateRegister = vi.fn();
    const onNavigateReset = vi.fn();
    render(
      <Login
        onLogin={vi.fn()}
        onNavigateRegister={onNavigateRegister}
        onNavigateReset={onNavigateReset}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Esqueci minha senha' }));
    expect(onNavigateRegister).toHaveBeenCalledTimes(1);
    expect(onNavigateReset).toHaveBeenCalledTimes(1);
  });
});
