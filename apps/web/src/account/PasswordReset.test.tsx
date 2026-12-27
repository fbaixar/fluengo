// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountRequestError } from './errors.ts';
import { PasswordReset } from './PasswordReset.tsx';
import {
  codeRequested,
  deferred,
  otherCodeRequested,
  otherRequestId,
  session,
} from './test-utils.ts';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function setup(overrides: Partial<ComponentProps<typeof PasswordReset>> = {}) {
  const onRequestCode = overrides.onRequestCode ?? vi.fn().mockResolvedValue(codeRequested);
  const onConfirm = overrides.onConfirm ?? vi.fn().mockResolvedValue(session);
  const onSuccess = overrides.onSuccess ?? vi.fn();
  render(
    <PasswordReset
      {...overrides}
      onRequestCode={onRequestCode}
      onConfirm={onConfirm}
      onSuccess={onSuccess}
    />,
  );
  return { onRequestCode, onConfirm, onSuccess };
}

async function goToCode() {
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
  await screen.findByRole('heading', { name: 'Confirme o código' });
}

function fillCode(code = '123456', password = 'novasegredo1') {
  fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), {
    target: { value: code },
  });
  fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: password } });
}

describe('PasswordReset', () => {
  it('passo 1 usa linguagem neutra e valida o e-mail', async () => {
    const onRequestCode = vi.fn();
    setup({ onRequestCode });

    expect(screen.getByText(/Se esse e-mail tiver uma conta, enviaremos um código/i)).toBeTruthy();
    const email = screen.getByLabelText('E-mail') as HTMLInputElement;
    expect(email.autocomplete).toBe('email');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(onRequestCode).not.toHaveBeenCalled();
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Digite um e-mail válido.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(email));
  });

  it.each([
    [
      'muitas tentativas',
      new AccountRequestError('RATE_LIMITED', { retryAfterSeconds: 45 }),
      'Muitas tentativas. Tente de novo em 45 s.',
    ],
    [
      'sem conexão',
      new TypeError('Failed to fetch'),
      'Sem conexão. Confira a internet e tente de novo.',
    ],
  ])('trata %s no pedido e foca o alerta', async (_name, error, message) => {
    setup({ onRequestCode: vi.fn().mockRejectedValue(error) });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });

  it.each(['NOT_FOUND', 'INVALID_CREDENTIALS', 'FORBIDDEN'] as const)(
    'não revela se a conta existe quando o pedido falha com %s',
    async (code) => {
      setup({
        onRequestCode: vi.fn().mockRejectedValue(new AccountRequestError(code)),
      });
      fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe('Não conseguimos enviar o e-mail agora. Tente de novo.');
      expect(alert.textContent).not.toMatch(/não existe|não cadastrad|não encontrad|já tiver/i);
      await waitFor(() => expect(document.activeElement).toBe(alert));
    },
  );

  it('mapeia VALIDATION_FAILED do pedido no campo de e-mail', async () => {
    setup({
      onRequestCode: vi
        .fn()
        .mockRejectedValue(new AccountRequestError('VALIDATION_FAILED', { fields: ['email'] })),
    });
    const email = screen.getByLabelText('E-mail');
    fireEvent.change(email, { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));

    await waitFor(() => expect(email.getAttribute('aria-invalid')).toBe('true'));
    await waitFor(() => expect(document.activeElement).toBe(email));
  });

  it('impede envio duplo no passo 1', async () => {
    const pending = deferred<typeof codeRequested>();
    const onRequestCode = vi.fn(() => pending.promise);
    setup({ onRequestCode });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    const button = screen.getByRole('button', { name: 'Enviar código' }) as HTMLButtonElement;
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onRequestCode).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
    pending.resolve(codeRequested);
    await screen.findByRole('heading', { name: 'Confirme o código' });
  });

  it('passo 2 mostra validade, autocomplete, colar código e mostrar senha', async () => {
    setup();
    await goToCode();

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Confirme o código' }),
      ),
    );
    expect(screen.getByRole('timer').textContent).toContain('15:00');
    expect(screen.getByText(/Se esse e-mail tiver uma conta/i)).toBeTruthy();
    expect(screen.queryByText(/não existe|não cadastrad|conta encontrada/i)).toBeNull();

    const code = screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement;
    const password = screen.getByLabelText('Nova senha') as HTMLInputElement;
    expect(code.autocomplete).toBe('one-time-code');
    expect(code.inputMode).toBe('numeric');
    expect(password.autocomplete).toBe('new-password');

    expect(fireEvent.paste(code, { clipboardData: { getData: () => '123-456' } })).toBe(true);
    fireEvent.change(code, { target: { value: '123-456' } });
    expect(code.value).toBe('123456');

    const show = screen.getByRole('button', { name: 'Mostrar nova senha' });
    fireEvent.click(show);
    expect(password.type).toBe('text');
    expect(show.getAttribute('aria-pressed')).toBe('true');
  });

  it('valida código e nova senha e foca o primeiro erro', async () => {
    const onConfirm = vi.fn();
    setup({ onConfirm });
    await goToCode();

    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));
    const code = screen.getByLabelText('Código de 6 dígitos');
    const password = screen.getByLabelText('Nova senha');
    expect(code.getAttribute('aria-invalid')).toBe('true');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(code));

    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.change(password, { target: { value: 'curta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));
    await waitFor(() => expect(document.activeElement).toBe(password));
    expect(code.getAttribute('aria-invalid')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirma com requestId guardado, limpa segredos e entra na conta', async () => {
    const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')];
    const { onConfirm, onSuccess } = setup();
    await goToCode();
    fillCode('123456', 'novasegredo1');
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));

    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({
        requestId: codeRequested.requestId,
        email: 'ana@example.com',
        code: '123456',
        password: 'novasegredo1',
        client: 'web',
      }),
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(session));
    expect(await screen.findByRole('heading', { name: 'Senha alterada' })).toBeTruthy();
    expect(screen.getByText('Senha alterada.')).toBeTruthy();
    expect(screen.queryByText(/entrando/i)).toBeNull();
    expect(screen.queryByLabelText('Nova senha')).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain('novasegredo1');
      expect(JSON.stringify(spy.mock.calls)).not.toContain('123456');
    }
  });

  it('trata código inválido, foca o campo e reaproveita o pedido', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new AccountRequestError('INVALID_CODE'))
      .mockResolvedValueOnce(session);
    setup({ onConfirm });
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));

    const code = screen.getByLabelText('Código de 6 dígitos');
    await waitFor(() => expect(code.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByText(/Código inválido ou vencido/i)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(code));

    fireEvent.change(code, { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
    expect(onConfirm.mock.calls[1]?.[0]).toMatchObject({
      requestId: codeRequested.requestId,
      code: '654321',
    });
  });

  it.each([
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
      'erro inesperado',
      new AccountRequestError('UNAUTHENTICATED'),
      'Não foi possível confirmar agora. Tente de novo.',
    ],
  ])('trata %s na confirmação e foca o alerta', async (_name, error, message) => {
    setup({ onConfirm: vi.fn().mockRejectedValue(error) });
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });

  it('mapeia VALIDATION_FAILED da confirmação nos campos', async () => {
    setup({
      onConfirm: vi
        .fn()
        .mockRejectedValue(new AccountRequestError('VALIDATION_FAILED', { fields: ['password'] })),
    });
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));

    const password = screen.getByLabelText('Nova senha');
    await waitFor(() => expect(password.getAttribute('aria-invalid')).toBe('true'));
    await waitFor(() => expect(document.activeElement).toBe(password));
  });

  it('abre direto no passo do código com o pedido guardado válido e limpa ao confirmar', async () => {
    const onRequestCode = vi.fn();
    const onConfirm = vi.fn().mockResolvedValue(session);
    const onRequestChange = vi.fn();
    setup({
      onRequestCode,
      onConfirm,
      onRequestChange,
      initialRequest: {
        requestId: otherRequestId,
        email: 'voce@example.com',
        deadline: Date.now() + 120_000,
      },
    });

    expect(screen.getByRole('heading', { name: 'Confirme o código' })).toBeTruthy();
    expect(screen.getByText(/voce@example.com/)).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toContain('2:00');
    expect(screen.queryByLabelText('E-mail')).toBeNull();
    expect(onRequestCode).not.toHaveBeenCalled();
    expect(onRequestChange).not.toHaveBeenCalled();

    fillCode('123456', 'novasegredo1');
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          requestId: otherRequestId,
          email: 'voce@example.com',
          code: '123456',
          password: 'novasegredo1',
          client: 'web',
        }),
      ),
    );
    await waitFor(() => expect(onRequestChange).toHaveBeenCalledWith(null));
  });

  it('ignora pedido guardado vencido e avisa null para limpar o aparelho', async () => {
    const onRequestChange = vi.fn();
    setup({
      onRequestChange,
      initialRequest: {
        requestId: otherRequestId,
        email: 'voce@example.com',
        deadline: Date.now() - 1000,
      },
    });

    expect(screen.getByRole('heading', { name: 'Recuperar senha' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Confirme o código' })).toBeNull();
    expect(screen.queryByLabelText('Código de 6 dígitos')).toBeNull();
    await waitFor(() => expect(onRequestChange).toHaveBeenCalledWith(null));
    expect(onRequestChange).toHaveBeenCalledTimes(1);
  });

  it('avisa mudanças do pedido sem código nem senha', async () => {
    const onRequestChange = vi.fn();
    const onRequestCode = vi
      .fn()
      .mockResolvedValueOnce(codeRequested)
      .mockResolvedValueOnce(otherCodeRequested);
    setup({ onRequestChange, onRequestCode });

    await goToCode();
    expect(onRequestChange).toHaveBeenCalledTimes(1);
    const first = onRequestChange.mock.calls[0]?.[0];
    expect(first).toMatchObject({ requestId: codeRequested.requestId, email: 'ana@example.com' });
    expect(typeof first.deadline).toBe('number');
    expect(first.deadline).toBeGreaterThan(Date.now());
    expect(Object.keys(first).sort()).toEqual(['deadline', 'email', 'requestId']);
    expect(first).not.toHaveProperty('code');
    expect(first).not.toHaveProperty('password');

    fillCode('123456', 'novasegredo1');
    fireEvent.click(screen.getByRole('button', { name: 'Pedir outro código' }));
    await screen.findByText('Se esse e-mail tiver conta, enviamos outro código.');
    const second = onRequestChange.mock.calls[1]?.[0];
    expect(second).toMatchObject({
      requestId: otherCodeRequested.requestId,
      email: 'ana@example.com',
    });
    expect(Object.keys(second).sort()).toEqual(['deadline', 'email', 'requestId']);
    expect(JSON.stringify(onRequestChange.mock.calls)).not.toContain('123456');
    expect(JSON.stringify(onRequestChange.mock.calls)).not.toContain('novasegredo1');
    expect(JSON.stringify(onRequestChange.mock.calls)).not.toMatch(/"(code|password|senha)"/);

    fireEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }));
    expect(onRequestChange).toHaveBeenLastCalledWith(null);
  });

  it('pede outro código, guarda o novo requestId e limpa os segredos', async () => {
    const onRequestCode = vi
      .fn()
      .mockResolvedValueOnce(codeRequested)
      .mockResolvedValueOnce(otherCodeRequested);
    const { onConfirm } = setup({ onRequestCode });
    await goToCode();
    fillCode();

    fireEvent.click(screen.getByRole('button', { name: 'Pedir outro código' }));
    expect(
      await screen.findByText('Se esse e-mail tiver conta, enviamos outro código.'),
    ).toBeTruthy();
    expect(onRequestCode).toHaveBeenCalledTimes(2);
    expect((screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Nova senha') as HTMLInputElement).value).toBe('');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('Código de 6 dígitos')),
    );

    fillCode('654321', 'outrasenha12');
    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: otherCodeRequested.requestId, code: '654321' }),
      ),
    );
  });

  it('se pedir outro código falhar, mantém o pedido anterior', async () => {
    const onRequestCode = vi
      .fn()
      .mockResolvedValueOnce(codeRequested)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const { onConfirm } = setup({ onRequestCode });
    await goToCode();
    fillCode();

    fireEvent.click(screen.getByRole('button', { name: 'Pedir outro código' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Sem conexão. Confira a internet e tente de novo.');
    await waitFor(() => expect(document.activeElement).toBe(alert));

    fireEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: codeRequested.requestId }),
      ),
    );
  });

  it('impede pedido duplo de outro código', async () => {
    const second = deferred<typeof codeRequested>();
    const onRequestCode = vi
      .fn()
      .mockResolvedValueOnce(codeRequested)
      .mockImplementationOnce(() => second.promise);
    setup({ onRequestCode });
    await goToCode();
    const button = screen.getByRole('button', { name: 'Pedir outro código' }) as HTMLButtonElement;
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onRequestCode).toHaveBeenCalledTimes(2);
    expect(button.disabled).toBe(true);
    second.resolve(otherCodeRequested);
    await screen.findByText('Se esse e-mail tiver conta, enviamos outro código.');
  });

  it('mostra o vencimento do código e permite pedir outro depois de vencer', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T12:00:00Z'));
    const onRequestChange = vi.fn();
    setup({ onRequestChange });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
      await Promise.resolve();
    });
    expect(screen.getByRole('timer').textContent).toContain('15:00');
    expect(onRequestChange).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(900_000);
    });
    expect(screen.getByText('O código venceu. Peça outro código.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pedir outro código' })).toBeTruthy();
    expect(onRequestChange).toHaveBeenLastCalledWith(null);
    expect(onRequestChange).toHaveBeenCalledTimes(2);
  });

  it('volta para outro e-mail limpando o pedido', async () => {
    setup();
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }));
    expect(await screen.findByRole('heading', { name: 'Recuperar senha' })).toBeTruthy();
    expect(screen.queryByLabelText('Código de 6 dígitos')).toBeNull();
    expect(screen.queryByLabelText('Nova senha')).toBeNull();
  });
});
