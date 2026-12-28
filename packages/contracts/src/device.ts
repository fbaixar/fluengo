// Registro de aparelho (uma instalação do app ou um navegador). Ver `docs/dispositivos.md`.
// Não é o "aparelho conhecido" de `deviceHeader`, que só serve aos limites de tentativas.
import { z } from 'zod';
import { courseIdSchema, learnerLocaleSchema, text } from './content.ts';

/**
 * Token do aparelho: na web vai em cookie `HttpOnly` próprio; no Android, em `Authorization:
 * Bearer` sem conta e neste cabeçalho quando o Bearer já é o da sessão.
 */
export const installationHeader = 'x-fluengo-installation';
export const installationTokenSchema = z.string().regex(/^dev_[\w-]{43}$/);

/**
 * Visita: o período de visitante do aparelho entre duas entradas. O registro devolve a atual, o
 * cliente a guarda em cada evento feito como visitante e a manda de volta neste cabeçalho.
 */
export const visitHeader = 'x-fluengo-visit';

const isoDateTime = z.iso.datetime({ offset: true });
const platform = z.enum(['web', 'android']);

export const deviceRegistrationRequestSchema = z.strictObject({
  client: platform,
  appVersion: z.string().regex(/^[\w.+-]{1,32}$/),
  locale: learnerLocaleSchema,
});
/** `token` só no Android; na web vai no cookie. */
export const deviceRegistrationResponseSchema = z.strictObject({
  deviceId: z.uuid(),
  token: installationTokenSchema.optional(),
  visit: z.uuid(),
});
/** Na web a resposta é um objeto vazio e o token novo vai no cookie. */
export const deviceTokenResponseSchema = z.strictObject({
  token: installationTokenSchema.optional(),
});

const consent = z.strictObject({
  granted: z.boolean(),
  /** Versão do texto mostrado na última decisão; `null` enquanto não houve decisão. */
  textVersion: text.nullable(),
  decidedAt: isoDateTime.nullable(),
});
export const deviceConsentResponseSchema = z.strictObject({ statistics: consent, ads: consent });
const decision = z.strictObject({
  granted: z.boolean(),
  textVersion: z.string().regex(/^[\w.+-]{1,32}$/),
});
export const deviceConsentRequestSchema = z
  .strictObject({ statistics: decision.optional(), ads: decision.optional() })
  .refine((body) => body.statistics !== undefined || body.ads !== undefined, {
    message: 'envie statistics ou ads',
  });

export const deviceSchema = z.strictObject({
  id: z.uuid(),
  platform,
  appVersion: text,
  locale: learnerLocaleSchema,
  firstSeenAt: isoDateTime,
  lastSeenAt: isoDateTime,
});
/** O que se guarda do aparelho, para exportar. */
export const deviceDataSchema = deviceSchema.extend({
  consent: deviceConsentResponseSchema,
  /** Só existe com a estatística aceita; sem `course` é a presença no dia. */
  activity: z.array(z.strictObject({ day: z.iso.date(), course: courseIdSchema.optional() })),
});
export const accountDevicesResponseSchema = z.strictObject({
  devices: z.array(deviceSchema.extend({ current: z.boolean() })),
});

export const deviceExportResponseSchema = z.strictObject({
  exportedAt: isoDateTime,
  device: deviceDataSchema,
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
});

export type Device = z.infer<typeof deviceSchema>;
export type DeviceData = z.infer<typeof deviceDataSchema>;
export type DevicePlatform = z.infer<typeof platform>;
export type DeviceRegistrationRequest = z.infer<typeof deviceRegistrationRequestSchema>;
export type DeviceConsent = z.infer<typeof deviceConsentResponseSchema>;
export type DeviceConsentRequest = z.infer<typeof deviceConsentRequestSchema>;
