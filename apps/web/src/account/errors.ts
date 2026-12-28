import { copy } from '../language/messages/account.ts';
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
 * Mensagens curtas do idioma da interface. Nenhuma delas muda conforme a conta exista ou
 * não: pedidos de código e credenciais inválidas usam sempre o mesmo texto.
 */
export function accountErrorMessage(
  failure: AccountFailure,
  context: AccountMessageContext = 'general',
): string {
  if (failure.code === 'OFFLINE') {
    return copy().semConexaoConfiraAInternetE;
  }
  if (failure.code === 'RATE_LIMITED') {
    return failure.retryAfterSeconds !== undefined
      ? copy().muitasTentativasTenteDeNovoEm(formatWait(failure.retryAfterSeconds))
      : copy().muitasTentativasEspereUmPoucoE;
  }
  if (context === 'requestCode') {
    if (failure.code === 'VALIDATION_FAILED') return copy().confiraOsDadosETenteDe;
    if (failure.code === 'INTERNAL_ERROR') {
      return copy().algoDeuErradoDoNossoLado;
    }
    return copy().naoConseguimosEnviarOEMail;
  }
  if (context === 'codeConfirm') {
    if (failure.code === 'INVALID_CODE') {
      return copy().codigoInvalidoOuVencidoConfiraOs;
    }
    if (failure.code === 'VALIDATION_FAILED') return copy().confiraOsDadosETenteDe;
    return copy().naoFoiPossivelConfirmarAgoraTente;
  }
  switch (failure.code) {
    case 'VALIDATION_FAILED':
      return copy().confiraOsDadosETenteDe;
    case 'UNAUTHENTICATED':
      return copy().suaSessaoTerminouEntreDeNovo;
    case 'INVALID_CREDENTIALS':
      if (context === 'changePassword') return copy().suaSenhaAtualNaoConfere;
      if (context === 'deleteAccount') return copy().suaSenhaNaoConfere;
      return copy().eMailOuSenhaNaoConferem;
    case 'INVALID_CODE':
      return copy().codigoInvalidoOuVencidoConfiraOs;
    case 'ORIGIN_NOT_ALLOWED':
    case 'FORBIDDEN':
    case 'NOT_FOUND':
    case 'INTERNAL_ERROR':
      return copy().naoFoiPossivelConcluirAgoraTente;
    default:
      return copy().naoFoiPossivelConcluirAgoraTente;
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
