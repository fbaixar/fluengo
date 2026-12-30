// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountRequestError } from './errors.ts';
import { marketingTextVersion } from './AccountChoices.tsx';
import { identity } from '../legal/identity.ts';
import { Register } from './Register.tsx';
import {
  codeRequested,
  deferred,
  otherCodeRequested,
  otherRequestId,
  session,
  user,
} from './test-utils.ts';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function setup(overrides: Partial<ComponentProps<typeof Register>> = {}) {
  const onRequestCode = overrides.onRequestCode ?? vi.fn().mockResolvedValue(codeRequested);
  const onConfirm = overrides.onConfirm ?? vi.fn().mockResolvedValue(session);
  const onSuccess = overrides.onSuccess ?? vi.fn();
  const view = render(
    <Register
      {...overrides}
      onRequestCode={onRequestCode}
      onConfirm={onConfirm}
      onSuccess={onSuccess}
    />,
  );
  return { onRequestCode, onConfirm, onSuccess, rerender: view.rerender };
}

async function goToCode() {
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('heading', { name: 'Confirme seu e-mail' });
}

function fillCode(code = '123456', password = 'segredo123') {
  fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), {
    target: { value: code },
  });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: password } });
  const adult = screen.getByLabelText<HTMLInputElement>('Tenho 18 anos ou mais');
  if (!adult.checked) fireEvent.click(adult);
}

describe('Register', () => {
  it('passo 1 avisa que o progresso de visitante será mantido e valida o e-mail', async () => {
    const onRequestCode = vi.fn();
    setup({ onRequestCode });

    expect(screen.getByText(/progresso de visitante será mantido/i)).toBeTruthy();
    const email = screen.getByLabelText('E-mail') as HTMLInputElement;
    expect(email.autocomplete).toBe('email');

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(onRequestCode).not.toHaveBeenCalled();
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Digite um e-mail válido.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(email));
  });

  it.each([
    [
      'muitas tentativas',
      new AccountRequestError('RATE_LIMITED', { retryAfterSeconds: 60 }),
      'Muitas tentativas. Tente de novo em 1 min.',
    ],
    [
      'sem conexão',
      new TypeError('Failed to fetch'),
      'Sem conexão. Confira a internet e tente de novo.',
    ],
  ])('trata %s no pedido do código e foca o alerta', async (_name, error, message) => {
    const onRequestCode = vi.fn().mockRejectedValue(error);
    setup({ onRequestCode });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(screen.queryByRole('heading', { name: 'Confirme seu e-mail' })).toBeNull();
  });

  it.each(['NOT_FOUND', 'INVALID_CREDENTIALS', 'FORBIDDEN'] as const)(
    'não revela se a conta existe quando o pedido falha com %s',
    async (code) => {
      const onRequestCode = vi.fn().mockRejectedValue(new AccountRequestError(code));
      setup({ onRequestCode });
      fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
      fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe('Não conseguimos enviar o e-mail agora. Tente de novo.');
      expect(alert.textContent).not.toMatch(/não existe|não cadastrad|não encontrad|já tiver/i);
      await waitFor(() => expect(document.activeElement).toBe(alert));
    },
  );

  it('mapeia VALIDATION_FAILED do pedido no campo de e-mail', async () => {
    const onRequestCode = vi
      .fn()
      .mockRejectedValue(new AccountRequestError('VALIDATION_FAILED', { fields: ['email'] }));
    setup({ onRequestCode });
    const email = screen.getByLabelText('E-mail');
    fireEvent.change(email, { target: { value: 'ana@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await waitFor(() => expect(email.getAttribute('aria-invalid')).toBe('true'));
    await waitFor(() => expect(document.activeElement).toBe(email));
    expect(screen.getByText('Digite um e-mail válido.')).toBeTruthy();
  });

  it('impede envio duplo no passo 1', async () => {
    const pending = deferred<typeof codeRequested>();
    const onRequestCode = vi.fn(() => pending.promise);
    setup({ onRequestCode });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    const button = screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement;
    fireEvent.click(button);
    fireEvent.click(button);

    expect(onRequestCode).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe('Enviando...');
    pending.resolve(codeRequested);
    await screen.findByRole('heading', { name: 'Confirme seu e-mail' });
  });

  it('passo 2 mostra validade, aceita colar o código e usa autocomplete correto', async () => {
    setup();
    await goToCode();

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Confirme seu e-mail' }),
      ),
    );
    expect(screen.getByRole('timer').textContent).toContain('15:00');
    expect(screen.getByText(/Se esse e-mail já tiver conta/i)).toBeTruthy();
    expect(screen.getByText('Seu progresso de visitante será mantido.')).toBeTruthy();
    expect(screen.queryByText(/não existe|não cadastrad|conta encontrada/i)).toBeNull();

    const code = screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement;
    const password = screen.getByLabelText('Senha') as HTMLInputElement;
    expect(code.autocomplete).toBe('one-time-code');
    expect(code.inputMode).toBe('numeric');
    expect(password.autocomplete).toBe('new-password');

    const pasteAllowed = fireEvent.paste(code, {
      clipboardData: { getData: () => '123 456' },
    });
    expect(pasteAllowed).toBe(true);
    fireEvent.change(code, { target: { value: '123 456' } });
    expect(code.value).toBe('123456');
    fireEvent.change(code, { target: { value: '12a34567' } });
    expect(code.value).toBe('123456');

    const show = screen.getByRole('button', { name: 'Mostrar senha' });
    fireEvent.click(show);
    expect(password.type).toBe('text');
    expect(show.getAttribute('aria-pressed')).toBe('true');
  });

  it('valida código e senha e foca o primeiro erro', async () => {
    const onConfirm = vi.fn();
    setup({ onConfirm });
    await goToCode();

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    const code = screen.getByLabelText('Código de 6 dígitos');
    const password = screen.getByLabelText('Senha');
    expect(code.getAttribute('aria-invalid')).toBe('true');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Digite os 6 dígitos do código.')).toBeTruthy();
    expect(screen.getAllByText('Use de 8 a 128 caracteres.').length).toBeGreaterThanOrEqual(2);
    await waitFor(() => expect(document.activeElement).toBe(code));
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.change(password, { target: { value: 'curta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(code.getAttribute('aria-invalid')).toBeNull();
    expect(password.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(password));

    fireEvent.change(code, { target: { value: '123' } });
    fireEvent.change(password, { target: { value: 'segredo123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(code.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(code));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirma com o requestId guardado, limpa segredos e avisa o sucesso', async () => {
    const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')];
    const { onConfirm, onSuccess } = setup({ progressState: 'sent' });
    await goToCode();
    fillCode('123456', 'segredo123');
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({
        requestId: codeRequested.requestId,
        email: 'ana@example.com',
        code: '123456',
        password: 'segredo123',
        client: 'web',
        acceptance: {
          adult: true,
          terms: identity.vigencia,
          marketing: { granted: false, textVersion: marketingTextVersion },
        },
      }),
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(session));
    expect(await screen.findByRole('heading', { name: 'Conta criada' })).toBeTruthy();
    expect(screen.getByText('Conta criada.')).toBeTruthy();
    expect(
      screen.getByText(/Seu progresso de visitante foi enviado para a sua conta/i),
    ).toBeTruthy();
    expect(screen.queryByText(/foi mantido/i)).toBeNull();
    expect(screen.queryByLabelText('Senha')).toBeNull();
    expect(screen.queryByLabelText('Código de 6 dígitos')).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain('segredo123');
      expect(JSON.stringify(spy.mock.calls)).not.toContain('123456');
    }
  });

  it('mostra texto honesto do progresso ao concluir e acompanha mudanças de estado', async () => {
    const onRequestCode = vi.fn().mockResolvedValue(codeRequested);
    const onConfirm = vi.fn().mockResolvedValue(session);
    const { rerender } = render(
      <Register onRequestCode={onRequestCode} onConfirm={onConfirm} progressState="sending" />,
    );
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByText('Conta criada.')).toBeTruthy();
    expect(screen.getByText(/Enviando seu progresso de visitante/i)).toBeTruthy();
    expect(screen.queryByText(/foi mantido/i)).toBeNull();

    rerender(<Register onRequestCode={onRequestCode} onConfirm={onConfirm} progressState="sent" />);
    expect(
      screen.getByText(/Seu progresso de visitante foi enviado para a sua conta/i),
    ).toBeTruthy();

    rerender(
      <Register onRequestCode={onRequestCode} onConfirm={onConfirm} progressState="failed" />,
    );
    expect(
      screen.getByText(/Não foi possível enviar seu progresso de visitante agora/i),
    ).toBeTruthy();
    expect(screen.getByText(/segue guardado neste aparelho/i)).toBeTruthy();
    expect(screen.queryByText(/foi mantido/i)).toBeNull();
  });

  it('sem progressState mostra só "Conta criada.", sem anunciar envio', async () => {
    const onRequestCode = vi.fn().mockResolvedValue(codeRequested);
    const onConfirm = vi.fn().mockResolvedValue(session);
    render(<Register onRequestCode={onRequestCode} onConfirm={onConfirm} />);
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByText('Conta criada.')).toBeTruthy();
    expect(screen.queryByText(/enviando|enviado|enviar/i)).toBeNull();
  });

  it('enquanto pede outro código, só o botão de reenvio mostra espera', async () => {
    const second = deferred<typeof codeRequested>();
    const onRequestCode = vi
      .fn()
      .mockResolvedValueOnce(codeRequested)
      .mockImplementationOnce(() => second.promise);
    const { onConfirm } = setup({ onRequestCode });
    await goToCode();
    fillCode();
    const confirm = screen.getByRole('button', { name: 'Criar conta' }) as HTMLButtonElement;
    const resend = screen.getByRole('button', { name: 'Pedir outro código' }) as HTMLButtonElement;
    fireEvent.click(resend);

    expect(resend.textContent).toBe('Enviando...');
    expect(resend.getAttribute('aria-busy')).toBe('true');
    expect(confirm.textContent).toBe('Criar conta');
    expect(confirm.getAttribute('aria-busy')).toBeNull();
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
    second.resolve(otherCodeRequested);
    await screen.findByText('Enviamos outro e-mail com as instruções.');
  });

  it('enquanto confirma, só o botão de criar conta mostra espera', async () => {
    const pending = deferred<typeof session>();
    const onConfirm = vi.fn(() => pending.promise);
    const { onRequestCode } = setup({ onConfirm });
    await goToCode();
    fillCode();
    const confirm = screen.getByRole('button', { name: 'Criar conta' }) as HTMLButtonElement;
    const resend = screen.getByRole('button', { name: 'Pedir outro código' }) as HTMLButtonElement;
    fireEvent.click(confirm);

    expect(confirm.textContent).toBe('Criando conta...');
    expect(confirm.getAttribute('aria-busy')).toBe('true');
    expect(resend.textContent).toBe('Pedir outro código');
    expect(resend.getAttribute('aria-busy')).toBeNull();
    expect(resend.disabled).toBe(true);
    fireEvent.click(resend);
    expect(onRequestCode).toHaveBeenCalledTimes(1);
    pending.resolve(session);
    await screen.findByRole('heading', { name: 'Conta criada' });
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

    expect(screen.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeTruthy();
    expect(screen.getByText(/voce@example.com/)).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toContain('2:00');
    expect(screen.queryByLabelText('E-mail')).toBeNull();
    expect(onRequestCode).not.toHaveBeenCalled();
    expect(onRequestChange).not.toHaveBeenCalled();

    fillCode('123456', 'segredo123');
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          requestId: otherRequestId,
          email: 'voce@example.com',
          code: '123456',
          password: 'segredo123',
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

    expect(screen.getByRole('heading', { name: 'Criar conta' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Confirme seu e-mail' })).toBeNull();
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

    fillCode('123456', 'segredo123');
    fireEvent.click(screen.getByRole('button', { name: 'Pedir outro código' }));
    await screen.findByText('Enviamos outro e-mail com as instruções.');
    const second = onRequestChange.mock.calls[1]?.[0];
    expect(second).toMatchObject({
      requestId: otherCodeRequested.requestId,
      email: 'ana@example.com',
    });
    expect(Object.keys(second).sort()).toEqual(['deadline', 'email', 'requestId']);
    expect(JSON.stringify(onRequestChange.mock.calls)).not.toContain('123456');
    expect(JSON.stringify(onRequestChange.mock.calls)).not.toContain('segredo123');
    expect(JSON.stringify(onRequestChange.mock.calls)).not.toMatch(/"(code|password|senha)"/);

    fireEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }));
    expect(onRequestChange).toHaveBeenLastCalledWith(null);
  });

  it('trata código inválido, foca o campo e permite tentar de novo com o mesmo pedido', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new AccountRequestError('INVALID_CODE'))
      .mockResolvedValueOnce(session);
    setup({ onConfirm });
    await goToCode();
    fillCode('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    const code = screen.getByLabelText('Código de 6 dígitos');
    await waitFor(() => expect(code.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByText(/Código inválido ou vencido/i)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(code));

    fireEvent.change(code, { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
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
      new AccountRequestError('INVALID_CREDENTIALS'),
      'Não foi possível confirmar agora. Tente de novo.',
    ],
  ])('trata %s na confirmação e foca o alerta', async (_name, error, message) => {
    const onConfirm = vi.fn().mockRejectedValue(error);
    setup({ onConfirm });
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });

  it('mapeia VALIDATION_FAILED da confirmação nos campos', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValue(
        new AccountRequestError('VALIDATION_FAILED', { fields: ['password', 'code'] }),
      );
    setup({ onConfirm });
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    const code = screen.getByLabelText('Código de 6 dígitos');
    const password = screen.getByLabelText('Senha');
    await waitFor(() => expect(code.getAttribute('aria-invalid')).toBe('true'));
    expect(password.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(code));
  });

  it('pede outro código, guarda o novo requestId e limpa código e senha', async () => {
    const onRequestCode = vi
      .fn()
      .mockResolvedValueOnce(codeRequested)
      .mockResolvedValueOnce(otherCodeRequested);
    const { onConfirm } = setup({ onRequestCode });
    await goToCode();
    fillCode('123456', 'segredo123');

    fireEvent.click(screen.getByRole('button', { name: 'Pedir outro código' }));
    expect(await screen.findByText('Enviamos outro e-mail com as instruções.')).toBeTruthy();
    expect(onRequestCode).toHaveBeenCalledTimes(2);
    expect(onRequestCode).toHaveBeenLastCalledWith({ email: 'ana@example.com' });
    expect((screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Senha') as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('timer').textContent).toContain('15:00');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('Código de 6 dígitos')),
    );

    fillCode('654321');
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({ requestId: otherCodeRequested.requestId, code: '654321' }),
      ),
    );
  });

  it('se pedir outro código falhar, mantém o pedido anterior e foca o alerta', async () => {
    const onRequestCode = vi
      .fn()
      .mockResolvedValueOnce(codeRequested)
      .mockRejectedValueOnce(new AccountRequestError('RATE_LIMITED', { retryAfterSeconds: 20 }));
    const { onConfirm } = setup({ onRequestCode });
    await goToCode();
    fillCode();

    fireEvent.click(screen.getByRole('button', { name: 'Pedir outro código' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Muitas tentativas. Tente de novo em 20 s.');
    await waitFor(() => expect(document.activeElement).toBe(alert));

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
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
    expect(button.textContent).toBe('Enviando...');
    second.resolve(otherCodeRequested);
    await screen.findByText('Enviamos outro e-mail com as instruções.');
  });

  it('mostra o vencimento do código e permite pedir outro depois de vencer', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T12:00:00Z'));
    const onRequestChange = vi.fn();
    const { onRequestCode } = setup({ onRequestChange });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@example.com' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
      await Promise.resolve();
    });
    expect(screen.getByRole('timer').textContent).toContain('15:00');
    expect(onRequestCode).toHaveBeenCalledTimes(1);
    expect(onRequestChange).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole('timer').textContent).toContain('14:00');

    act(() => {
      vi.advanceTimersByTime(840_000);
    });
    expect(screen.getByText('O código venceu. Peça outro código.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pedir outro código' })).toBeTruthy();
    expect(onRequestChange).toHaveBeenLastCalledWith(null);
    expect(onRequestChange).toHaveBeenCalledTimes(2);
  });

  it('volta para outro e-mail limpando o pedido e os segredos', async () => {
    setup();
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }));

    expect(await screen.findByRole('heading', { name: 'Criar conta' })).toBeTruthy();
    expect(screen.queryByLabelText('Código de 6 dígitos')).toBeNull();
    expect(screen.queryByLabelText('Senha')).toBeNull();
  });

  it('sem marcar 18 anos não gasta o código; novidades vão só se marcadas', async () => {
    const { onConfirm } = setup();
    await goToCode();
    fillCode();
    const adult = screen.getByLabelText<HTMLInputElement>('Tenho 18 anos ou mais');
    fireEvent.click(adult);
    expect(adult.checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect((await screen.findByRole('alert')).textContent).toContain('18 anos ou mais');
    expect(document.activeElement).toBe(adult);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(adult);
    expect(screen.queryByRole('alert')).toBeNull();
    const news = screen.getByLabelText<HTMLInputElement>(/Quero receber novidades/);
    expect(news.checked).toBe(false);
    fireEvent.click(news);
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          acceptance: {
            adult: true,
            terms: identity.vigencia,
            marketing: { granted: true, textVersion: marketingTextVersion },
          },
        }),
      ),
    );
  });

  it('trocar o e-mail desmarca as escolhas feitas para o anterior', async () => {
    setup();
    await goToCode();
    const boxes = () => screen.getAllByRole<HTMLInputElement>('checkbox');
    expect(boxes()).toHaveLength(3);
    for (const box of boxes()) fireEvent.click(box);
    expect(boxes().every((box) => box.checked)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Usar outro e-mail' }));
    await screen.findByRole('heading', { name: 'Criar conta' });
    await goToCode();
    expect(boxes().some((box) => box.checked)).toBe(false);
  });

  it('mostra país opcional e a caixa de comunidade desmarcada depois do código', async () => {
    setup({ onSaveProfile: vi.fn().mockResolvedValue({}) });
    await goToCode();
    const country = screen.getByLabelText('País (opcional)') as HTMLSelectElement;
    const options = within(country).getAllByRole('option');
    expect(options.slice(0, 3).map((option) => option.textContent)).toEqual([
      'Prefiro não dizer',
      'Brasil',
      'Colômbia',
    ]);
    const box = screen.getByRole('checkbox', {
      name: /Quero aparecer no ranking e nas dúvidas/,
    }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(screen.getByText(/Os outros veem o nome do seu Flui/)).toBeTruthy();
  });

  it('ao criar a conta envia país e comunidade com setProfile e avisa quando salva', async () => {
    const onSaveProfile = vi.fn().mockResolvedValue({});
    setup({ onSaveProfile });
    await goToCode();
    fireEvent.change(screen.getByLabelText('País (opcional)'), { target: { value: 'CO' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Quero aparecer/ }));
    fillCode('123456', 'segredo123');
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('heading', { name: 'Conta criada' })).toBeTruthy();
    await waitFor(() =>
      expect(onSaveProfile).toHaveBeenCalledWith({ country: 'CO', community: true }, user.id),
    );
    expect(await screen.findByText('Sua escolha de comunidade foi salva.')).toBeTruthy();
  });

  it('sem escolher país nem marcar a caixa, chama setProfile com país nulo e comunidade falsa', async () => {
    const onSaveProfile = vi.fn().mockResolvedValue({});
    setup({ onSaveProfile });
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await screen.findByRole('heading', { name: 'Conta criada' });
    await waitFor(() =>
      expect(onSaveProfile).toHaveBeenCalledWith({ country: null, community: false }, user.id),
    );
  });

  it('se setProfile falhar, a conta continua criada e avisa para tentar no Perfil', async () => {
    const onSaveProfile = vi.fn().mockRejectedValue(new Error('rede'));
    const { onSuccess } = setup({ onSaveProfile });
    await goToCode();
    fillCode();
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('heading', { name: 'Conta criada' })).toBeTruthy();
    expect(onSuccess).toHaveBeenCalledWith(session);
    expect(screen.getByText('Conta criada.')).toBeTruthy();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'Sua conta foi criada, mas não deu para salvar a escolha de comunidade agora. Você pode tentar de novo no Perfil.',
    );
  });
});
