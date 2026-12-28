import type { ApiError, ErrorCode } from '@fluengo/contracts';

const errors = {
  VALIDATION_FAILED: [400, 'Confira os dados e tente de novo.'],
  ACCOUNT_CHANGED: [409, 'A conta deste navegador mudou.'],
  UNAUTHENTICATED: [401, 'Entre na sua conta para continuar.'],
  INVALID_CREDENTIALS: [401, 'E-mail ou senha não conferem.'],
  INVALID_CODE: [400, 'Código inválido ou vencido. Peça um novo código.'],
  ORIGIN_NOT_ALLOWED: [403, 'Pedido recusado por vir de outro endereço.'],
  NOT_FOUND: [404, 'Não encontramos isso.'],
  EVENT_CONFLICT: [409, 'Este identificador já foi usado em outra coisa.'],
  LESSON_CHANGED: [409, 'Esta lição mudou. Abra de novo para continuar.'],
  NOT_FOR_SALE: [409, 'Este item não se compra: ele se ganha estudando.'],
  ALREADY_OWNED: [409, 'Você já tem este item.'],
  STAGE_REQUIRED: [409, 'Seu filhote ainda precisa crescer um pouco para isso.'],
  ACHIEVEMENT_REQUIRED: [409, 'Este item pede uma conquista que ainda falta.'],
  INSUFFICIENT_SEEDS: [409, 'Faltam sementes. Uma lição rende mais algumas.'],
  NOT_OWNED: [409, 'Você ainda não tem este item.'],
  WRONG_CATEGORY: [409, 'Este item não serve para isso.'],
  NAME_REFUSED: [400, 'Que tal outro nome para o seu filhote?'],
  RATE_LIMITED: [429, 'Muitas tentativas. Espere um pouco e tente de novo.'],
  UNAVAILABLE: [503, 'O Flui não consegue conversar agora. Tente de novo daqui a pouco.'],
  INTERNAL_ERROR: [500, 'Algo deu errado do nosso lado. Tente de novo.'],
} as const satisfies Partial<Record<ErrorCode, readonly [number, string]>>;

export class HttpError extends Error {
  readonly status: number;
  readonly body: ApiError;
  readonly retryAfter: number | undefined;

  constructor(
    code: keyof typeof errors,
    options: { status?: number; fields?: string[]; retryAfter?: number; message?: string } = {},
  ) {
    const [status, fallback] = errors[code];
    const message = options.message ?? fallback;
    super(code);
    this.status = options.status ?? status;
    this.body = {
      error: { code, message, ...(options.fields ? { fields: options.fields } : {}) },
    };
    this.retryAfter = options.retryAfter;
  }
}
