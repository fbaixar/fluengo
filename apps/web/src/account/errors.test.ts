import { errorCodeSchema, type ErrorCode } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import {
  AccountRequestError,
  accountErrorMessage,
  failureFrom,
  serverFieldErrors,
} from './errors.ts';

const leakPattern = /não existe|não cadastrad|não encontrad|já cadastrad|conta inválida/i;

describe('falhas da conta', () => {
  it('lê AccountRequestError, ApiError, corpo com body e erro de rede', () => {
    expect(
      failureFrom(
        new AccountRequestError('RATE_LIMITED', {
          fields: ['email'],
          retryAfterSeconds: 42,
        }),
      ),
    ).toEqual({ code: 'RATE_LIMITED', fields: ['email'], retryAfterSeconds: 42 });

    expect(
      failureFrom({
        error: { code: 'VALIDATION_FAILED', message: 'Confira.', fields: ['password'] },
      }),
    ).toEqual({ code: 'VALIDATION_FAILED', fields: ['password'] });

    expect(
      failureFrom({
        body: { error: { code: 'INVALID_CODE', message: 'Código.' } },
        retryAfter: 12,
      }),
    ).toEqual({ code: 'INVALID_CODE', retryAfterSeconds: 12 });

    expect(failureFrom(Object.assign(new Error('x'), { code: 'NOT_FOUND' }))).toEqual({
      code: 'NOT_FOUND',
    });
    expect(failureFrom(new TypeError('Failed to fetch'))).toEqual({ code: 'OFFLINE' });
    expect(failureFrom(new Error('network down'))).toEqual({ code: 'OFFLINE' });
    expect(failureFrom(new Error('boom'))).toEqual({ code: 'INTERNAL_ERROR' });
    expect(failureFrom('estranho')).toEqual({ code: 'INTERNAL_ERROR' });
  });

  it('explica todos os códigos do contrato em português sem revelar conta', () => {
    for (const code of errorCodeSchema.options) {
      const message = accountErrorMessage({ code });
      expect(message.length).toBeGreaterThan(10);
      expect(message).not.toMatch(leakPattern);
    }
    expect(accountErrorMessage({ code: 'OFFLINE' })).toBe(
      'Sem conexão. Confira a internet e tente de novo.',
    );
    expect(accountErrorMessage({ code: 'INVALID_CODE' })).toContain('Código inválido');
    expect(accountErrorMessage({ code: 'INVALID_CREDENTIALS' }, 'login')).toBe(
      'E-mail ou senha não conferem.',
    );
    expect(accountErrorMessage({ code: 'INVALID_CREDENTIALS' }, 'changePassword')).toBe(
      'Sua senha atual não confere.',
    );
    expect(accountErrorMessage({ code: 'INVALID_CREDENTIALS' }, 'deleteAccount')).toBe(
      'Sua senha não confere.',
    );
  });

  it('nenhum contexto deixa um código do contrato sem mensagem', () => {
    const contexts = [
      'general',
      'login',
      'changePassword',
      'deleteAccount',
      'requestCode',
      'codeConfirm',
    ] as const;
    for (const context of contexts) {
      for (const code of errorCodeSchema.options) {
        const message = accountErrorMessage({ code }, context);
        expect(message.length).toBeGreaterThan(10);
        expect(message).not.toMatch(leakPattern);
      }
    }
  });

  it('mostra o tempo de espera quando o contrato informa', () => {
    expect(accountErrorMessage({ code: 'RATE_LIMITED', retryAfterSeconds: 30 }, 'login')).toBe(
      'Muitas tentativas. Tente de novo em 30 s.',
    );
    expect(accountErrorMessage({ code: 'RATE_LIMITED', retryAfterSeconds: 600 }, 'login')).toBe(
      'Muitas tentativas. Tente de novo em 10 min.',
    );
  });

  it('pedidos de código usam sempre a mesma mensagem, exista ou não a conta', () => {
    const codes: ErrorCode[] = [
      'NOT_FOUND',
      'INVALID_CREDENTIALS',
      'FORBIDDEN',
      'ORIGIN_NOT_ALLOWED',
      'UNAUTHENTICATED',
    ];
    const messages = codes.map((code) => accountErrorMessage({ code }, 'requestCode'));
    expect(new Set(messages).size).toBe(1);
    expect(messages[0]).toBe('Não conseguimos enviar o e-mail agora. Tente de novo.');
    expect(messages[0]).not.toMatch(leakPattern);
    expect(accountErrorMessage({ code: 'RATE_LIMITED' }, 'requestCode')).toContain(
      'Muitas tentativas',
    );
    expect(accountErrorMessage({ code: 'VALIDATION_FAILED' }, 'requestCode')).toBe(
      'Confira os dados e tente de novo.',
    );
    expect(accountErrorMessage({ code: 'OFFLINE' }, 'requestCode')).toContain('Sem conexão');
  });

  it('confirmação de código também não varia por existência de conta', () => {
    const messages = (['NOT_FOUND', 'INVALID_CREDENTIALS', 'FORBIDDEN'] as const).map((code) =>
      accountErrorMessage({ code }, 'codeConfirm'),
    );
    expect(new Set(messages).size).toBe(1);
    expect(messages[0]).toBe('Não foi possível confirmar agora. Tente de novo.');
    expect(accountErrorMessage({ code: 'INVALID_CODE' }, 'codeConfirm')).toContain(
      'Código inválido',
    );
  });

  it('mapeia os campos do servidor respeitando a ordem do formulário', () => {
    const messages = { email: 'E-mail.', code: 'Código.', password: 'Senha.' };
    expect(
      serverFieldErrors(['password', 'email', 'code'], messages, ['email', 'code', 'password']),
    ).toEqual({
      errors: { password: 'Senha.', email: 'E-mail.', code: 'Código.' },
      first: 'email',
    });
    expect(serverFieldErrors(['desconhecido'], messages, ['email'])).toEqual({ errors: {} });
    expect(serverFieldErrors(undefined, messages, ['email'])).toEqual({ errors: {} });
  });
});
