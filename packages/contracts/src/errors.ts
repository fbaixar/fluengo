import { z } from 'zod';

/** Códigos estáveis: acrescente, mas não renomeie nem remova. */
export const errorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'REGISTRATION_FAILED',
  'INVALID_RESET_TOKEN',
  'ORIGIN_NOT_ALLOWED',
  'FORBIDDEN',
  'NOT_FOUND',
  'EVENT_CONFLICT',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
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
