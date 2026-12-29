// Conta e sessão.
import { z } from 'zod';
import { countrySchema, badgeSchema, publicIdSchema } from './community.ts';
import { courseIdSchema, text } from './content.ts';
import { deviceDataSchema } from './device.ts';

const email = z.email().max(254);
const password = z.string().min(8).max(128);
/** `web` recebe cookie; `android` recebe o token na resposta. */
const client = z.enum(['web', 'android']);
const isoDateTime = z.iso.datetime({ offset: true });
/** 256 bits em base64url. */
const opaqueId = z.string().regex(/^[\w-]{43}$/);

/**
 * Aparelho conhecido. Depois de uma entrada válida o servidor dá ao aparelho um identificador
 * aleatório: na web, em cookie `HttpOnly` próprio; no Android, em `deviceToken`, que o app
 * guarda e devolve neste cabeçalho ao entrar, pedir código e confirmar. Ele só dá ao aparelho
 * um contador de tentativas próprio naquela conta. Não autentica nada, expira, e é revogado ao
 * trocar ou recuperar a senha e ao sair de todos os aparelhos.
 */
export const deviceHeader = 'x-fluengo-device';

export const userSchema = z.strictObject({
  id: text,
  email,
  role: z.enum(['user', 'admin']),
});

export const loginRequestSchema = z.strictObject({
  email,
  password: z.string().min(1).max(128),
  client,
});
export const sessionResponseSchema = z.strictObject({
  user: userSchema,
  token: text.optional(),
  deviceToken: text.optional(),
});
/** Na web a sessão vai só no cookie `HttpOnly`; no Android, só como token no corpo. */
export const sessionResponseFor = {
  web: z.strictObject({ user: userSchema }),
  android: z.strictObject({ user: userSchema, token: text, deviceToken: text }),
} as const;

/**
 * Cadastro e recuperação de senha em dois passos. O pedido responde sempre igual (HTTP 202,
 * sem cookie nem token), exista ou não a conta; só a confirmação do código emite a sessão.
 * O código fica preso ao `requestId` devolvido no pedido (e não à rede de quem pediu): a
 * confirmação exige os dois. Um pedido novo não invalida o anterior nem gasta suas tentativas;
 * uma confirmação aceita encerra os outros pedidos da mesma conta e finalidade.
 * Todo código recusado (errado, vencido, usado, esgotado ou nunca enviado) é `INVALID_CODE`.
 */
export const verificationCodePolicy = {
  digits: 6,
  ttlSeconds: 900,
  maxAttempts: 5,
  singleUse: true,
} as const;
export const codeRequestedResponseSchema = z.strictObject({
  expiresInSeconds: z.literal(verificationCodePolicy.ttlSeconds),
  requestId: opaqueId,
});
const code = z.string().regex(/^\d{6}$/);
const codeConfirmation = z.strictObject({ requestId: opaqueId, email, code, password, client });

/** Se a conta já existe, o e-mail enviado explica como entrar e não leva código. */
export const registrationRequestSchema = z.strictObject({ email });
export const registrationConfirmSchema = codeConfirmation;
export const currentSessionResponseSchema = z.strictObject({ user: userSchema.nullable() });

export const changePasswordRequestSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: password,
});
export const passwordResetRequestSchema = z.strictObject({ email });
/** `password` é a senha nova. */
export const passwordResetConfirmSchema = codeConfirmation;
export const deleteAccountRequestSchema = z.strictObject({
  password: z.string().min(1).max(128),
});
export const accountExportResponseSchema = z.strictObject({
  exportedAt: isoDateTime,
  user: userSchema,
  events: z.array(z.record(z.string(), z.unknown())),
  studyDays: z.array(z.iso.date()),
  weeklyGoals: z.array(
    z.strictObject({ course: courseIdSchema, days: z.number().int().min(1).max(7) }),
  ),
  reviewCards: z.array(
    z.strictObject({
      course: courseIdSchema,
      itemId: text,
      box: z.number().int().nonnegative(),
      dueOn: z.iso.date(),
      lastReviewedOn: z.iso.date().nullable(),
    }),
  ),
  timeZone: text,
  /** O que a comunidade guarda da pessoa. */
  community: z
    .strictObject({
      publicId: publicIdSchema,
      country: countrySchema.nullable(),
      community: z.boolean(),
      badges: z.array(badgeSchema),
      posts: z.array(
        z.strictObject({
          id: z.uuid(),
          questionId: z.uuid().nullable(),
          lessonId: text,
          text: z.string(),
          createdAt: isoDateTime,
        }),
      ),
    })
    .optional(),
  /** Aparelhos ligados à conta; ausente quando não há nenhum. */
  devices: z.array(deviceDataSchema).optional(),
});

export type User = z.infer<typeof userSchema>;
export type RegistrationConfirm = z.infer<typeof registrationConfirmSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
export type AccountExport = z.infer<typeof accountExportResponseSchema>;
