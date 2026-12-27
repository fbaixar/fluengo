// Conta e sessão.
import { z } from 'zod';
import { courseIdSchema, text } from './content.ts';

const email = z.email().max(254);
const password = z.string().min(8).max(128);
/** `web` recebe cookie; `android` recebe o token na resposta. */
const client = z.enum(['web', 'android']);
const isoDateTime = z.iso.datetime({ offset: true });

export const userSchema = z.strictObject({
  id: text,
  email,
  role: z.enum(['user', 'admin']),
});

export const registerRequestSchema = z.strictObject({ email, password, client });
export const loginRequestSchema = z.strictObject({
  email,
  password: z.string().min(1).max(128),
  client,
});
export const sessionResponseSchema = z.strictObject({
  user: userSchema,
  token: text.optional(),
});
export const currentSessionResponseSchema = z.strictObject({ user: userSchema.nullable() });

export const changePasswordRequestSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: password,
});
/** A resposta é a mesma exista ou não o e-mail. */
export const passwordResetRequestSchema = z.strictObject({ email });
export const passwordResetConfirmSchema = z.strictObject({ token: text, password });
export const deleteAccountRequestSchema = z.strictObject({
  password: z.string().min(1).max(128),
});

export const accountExportResponseSchema = z.strictObject({
  exportedAt: isoDateTime,
  user: userSchema,
  events: z.array(z.record(z.string(), z.unknown())),
  studyDays: z.array(z.iso.date()),
  weeklyGoals: z.array(z.strictObject({ course: courseIdSchema, days: z.number().int() })),
});

export type User = z.infer<typeof userSchema>;
export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
export type AccountExport = z.infer<typeof accountExportResponseSchema>;
