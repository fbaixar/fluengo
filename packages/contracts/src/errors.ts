import { z } from 'zod';

/** Códigos estáveis: acrescente, mas não renomeie nem remova. */
export const errorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'INVALID_CODE',
  'ORIGIN_NOT_ALLOWED',
  'FORBIDDEN',
  'NOT_FOUND',
  'EVENT_CONFLICT',
  // A versão da lição do evento não é mais a publicada e não dá para corrigir.
  'LESSON_CHANGED',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  // Recusas da loja e do filhote; a regra é de `@fluengo/learning`.
  'NOT_FOR_SALE',
  'ALREADY_OWNED',
  'STAGE_REQUIRED',
  'ACHIEVEMENT_REQUIRED',
  'INSUFFICIENT_SEEDS',
  'NOT_OWNED',
  'WRONG_CATEGORY',
  'NAME_REFUSED',
  // Função desligada ou IA fora do ar (chamada de voz).
  'UNAVAILABLE',
  'ACCOUNT_CHANGED',
  // Comunidade: falta aceitar participar; dúvida ou resposta com contato ou palavrão.
  'COMMUNITY_REQUIRED',
  'POST_REFUSED',
  // Passou do que dá para fazer sem conta.
  'ACCOUNT_REQUIRED',
]);

export const apiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    message: z.string().min(1),
    /** Caminhos dos campos inválidos. */
    fields: z.array(z.string()).optional(),
  }),
});

export type ErrorCode = z.infer<typeof errorCodeSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
