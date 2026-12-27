import type { ApiError, ErrorCode } from '@fluengo/contracts';

const errors = {
  VALIDATION_FAILED: [400, 'Confira os dados e tente de novo.'],
  UNAUTHENTICATED: [401, 'Entre na sua conta para continuar.'],
  INVALID_CREDENTIALS: [401, 'E-mail ou senha não conferem.'],
  INVALID_CODE: [400, 'Código inválido ou vencido. Peça um novo código.'],
  ORIGIN_NOT_ALLOWED: [403, 'Pedido recusado por vir de outro endereço.'],
  NOT_FOUND: [404, 'Não encontramos isso.'],
  RATE_LIMITED: [429, 'Muitas tentativas. Espere um pouco e tente de novo.'],
  INTERNAL_ERROR: [500, 'Algo deu errado do nosso lado. Tente de novo.'],
} as const satisfies Partial<Record<ErrorCode, readonly [number, string]>>;

export class HttpError extends Error {
  readonly status: number;
  readonly body: ApiError;
  readonly retryAfter: number | undefined;

  constructor(
    code: keyof typeof errors,
    options: { status?: number; fields?: string[]; retryAfter?: number } = {},
  ) {
    const [status, message] = errors[code];
    super(code);
    this.status = options.status ?? status;
    this.body = {
      error: { code, message, ...(options.fields ? { fields: options.fields } : {}) },
    };
    this.retryAfter = options.retryAfter;
  }
}
