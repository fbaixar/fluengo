import { errorCodeSchema, type ErrorCode } from '@fluengo/contracts';

/** Falhas que a interface de conta sabe explicar sem expor detalhes internos. */
export type AccountFailureCode = ErrorCode | 'OFFLINE';

export interface AccountFailure {
  code: AccountFailureCode;
  fields?: string[];
  retryAfterSeconds?: number;
}

/** Erro opcional para quem liga as ações da conta à API. */
export class AccountRequestError extends Error {
  readonly code: ErrorCode;
  readonly fields?: string[];
  readonly retryAfterSeconds?: number;

  constructor(
    code: ErrorCode,
    options: { fields?: string[]; retryAfterSeconds?: number; message?: string } = {},
  ) {
    super(options.message ?? code);
    this.name = 'AccountRequestError';
    this.code = code;
    if (options.fields) this.fields = options.fields;
    if (options.retryAfterSeconds !== undefined) this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export type AccountMessageContext =
  'general' | 'login' | 'changePassword' | 'deleteAccount' | 'requestCode' | 'codeConfirm';

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

function asFields(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const fields = value.filter(
    (item): item is string => typeof item === 'string' && item.length > 0,
  );
  return fields.length > 0 ? fields : undefined;
}

function asSeconds(value: unknown): number | undefined {
  const number = typeof value === 'string' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) return undefined;
  return Math.ceil(number);
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && errorCodeSchema.safeParse(value).success;
}

/**
 * Transforma o erro lançado pelo cliente da API em um código estável. Aceita
 * `AccountRequestError`, o corpo `ApiError` do contrato e erros de rede.
 */
export function failureFrom(error: unknown): AccountFailure {
  if (error instanceof AccountRequestError) {
    return {
      code: error.code,
      ...(error.fields ? { fields: error.fields } : {}),
      ...(error.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: error.retryAfterSeconds }
        : {}),
    };
  }

  const record = asRecord(error);
  if (!record) return { code: 'INTERNAL_ERROR' };

  const body = asRecord(record.body);
  const nested = asRecord(record.error) ?? asRecord(body?.error);
  const candidate = nested?.code ?? record.code;
  if (isErrorCode(candidate)) {
    const fields = asFields(nested?.fields) ?? asFields(record.fields);
    const retryAfterSeconds =
      asSeconds(nested?.retryAfter) ??
      asSeconds(record.retryAfter) ??
      asSeconds(record.retryAfterSeconds) ??
      asSeconds(record.retryAfterHeader);
    return {
      code: candidate,
      ...(fields ? { fields } : {}),
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    };
  }

  const name = typeof record.name === 'string' ? record.name : '';
  const message = typeof record.message === 'string' ? record.message : '';
  if (
    error instanceof TypeError ||
    name === 'TypeError' ||
    /fetch|network|conex|internet|offline/i.test(message)
  ) {
    return { code: 'OFFLINE' };
  }
  return { code: 'INTERNAL_ERROR' };
}

function formatWait(seconds: number): string {
  const rounded = Math.max(1, Math.ceil(seconds));
  if (rounded < 60) return `${rounded} s`;
  return `${Math.ceil(rounded / 60)} min`;
}

/**
 * Mensagens curtas em português. Nenhuma delas muda conforme a conta exista ou
 * não: pedidos de código e credenciais inválidas usam sempre o mesmo texto.
 */
export function accountErrorMessage(
  failure: AccountFailure,
  context: AccountMessageContext = 'general',
): string {
  if (failure.code === 'OFFLINE') {
    return 'Sem conexão. Confira a internet e tente de novo.';
  }
  if (failure.code === 'RATE_LIMITED') {
    return failure.retryAfterSeconds !== undefined
      ? `Muitas tentativas. Tente de novo em ${formatWait(failure.retryAfterSeconds)}.`
      : 'Muitas tentativas. Espere um pouco e tente de novo.';
  }
  if (context === 'requestCode') {
    if (failure.code === 'VALIDATION_FAILED') return 'Confira os dados e tente de novo.';
    if (failure.code === 'INTERNAL_ERROR') {
      return 'Algo deu errado do nosso lado. Tente de novo.';
    }
    return 'Não conseguimos enviar o e-mail agora. Tente de novo.';
  }
  if (context === 'codeConfirm') {
    if (failure.code === 'INVALID_CODE') {
      return 'Código inválido ou vencido. Confira os dígitos ou peça outro código.';
    }
    if (failure.code === 'VALIDATION_FAILED') return 'Confira os dados e tente de novo.';
    return 'Não foi possível confirmar agora. Tente de novo.';
  }
  switch (failure.code) {
    case 'VALIDATION_FAILED':
      return 'Confira os dados e tente de novo.';
    case 'UNAUTHENTICATED':
      return 'Sua sessão terminou. Entre de novo para continuar.';
    case 'INVALID_CREDENTIALS':
      if (context === 'changePassword') return 'Sua senha atual não confere.';
      if (context === 'deleteAccount') return 'Sua senha não confere.';
      return 'E-mail ou senha não conferem.';
    case 'INVALID_CODE':
      return 'Código inválido ou vencido. Confira os dígitos ou peça outro código.';
    case 'ORIGIN_NOT_ALLOWED':
    case 'FORBIDDEN':
    case 'NOT_FOUND':
    case 'INTERNAL_ERROR':
      return 'Não foi possível concluir agora. Tente de novo.';
    default:
      return 'Não foi possível concluir agora. Tente de novo.';
  }
}

/** Erros de campo devolvidos pelo servidor, na ordem dos campos do formulário. */
export function serverFieldErrors(
  fields: string[] | undefined,
  messages: Record<string, string>,
  order: readonly string[],
): { errors: Record<string, string>; first?: string } {
  const errors: Record<string, string> = {};
  for (const field of fields ?? []) {
    if (messages[field] && !errors[field]) errors[field] = messages[field];
  }
  const first = order.find((field) => errors[field] !== undefined);
  return { errors, ...(first ? { first } : {}) };
}
