// Comunidade: perfil público, ranking da semana, selos, dúvidas por lição e avisos de erro.
// Nada aqui leva e-mail, nome real nem o id interno da conta.
import { z } from 'zod';
import { courseIdSchema, text } from './content.ts';

const isoDateTime = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();
/** PostgreSQL recusa NUL em texto. */
const noNul = (value: string) => !value.includes('\0');
const storedId = text.max(80).refine(noNul);

/** Idioma que se aprende: junta os cursos de públicos diferentes (`en` e `en-es` são inglês). */
export const communityLanguageSchema = z.enum(['en', 'es', 'pt', 'it']);

/** `FL-` e seis caracteres sem 0/O nem 1/I/L. Aleatório, único e para sempre da conta. */
export const publicIdSchema = z.string().regex(/^FL-[2-9A-HJKMNP-Z]{6}$/);
/** ISO 3166-1 alfa-2, em maiúsculas. */
export const countrySchema = z.string().regex(/^[A-Z]{2}$/);

/**
 * Selos de uma semana fechada. `gold`, `silver` e `bronze` são o pódio do ranking; `teacher`, quem
 * mais ajudou de verdade; `helper`, quem mais respondeu; `full-week`, quem estudou os sete dias.
 */
export const badgeKindSchema = z.enum([
  'gold',
  'silver',
  'bronze',
  'teacher',
  'helper',
  'full-week',
]);
export const badgeSchema = z
  .strictObject({
    kind: badgeKindSchema,
    /** `null` só em `full-week`, que não é de um idioma. */
    language: communityLanguageSchema.nullable(),
    /** Segunda-feira da semana (horário de Brasília). */
    week: z.iso.date(),
    /** Semana ISO do ano, para escrever "semana 53". */
    weekNumber: z.number().int().min(1).max(53),
  })
  .refine((badge) => (badge.kind === 'full-week') === (badge.language === null), {
    message: 'só a semana completa não tem idioma',
  });

/** O que os outros veem de alguém que aceitou participar. */
export const personSchema = z.strictObject({
  publicId: publicIdSchema,
  /** Nome do filhote com o sufixo ("Luna-Flui"); `null` para quem ainda não deu nome. */
  fluiName: text.nullable(),
  /** Primeira letra do nome do filhote; `F` sem nome. */
  initial: z.string().min(1).max(4),
  country: countrySchema.nullable(),
  /** Os três selos mais recentes. */
  badges: z.array(badgeSchema).max(3),
});

export const profileResponseSchema = z.strictObject({
  ...personSchema.shape,
  /** Todos os selos, do mais novo para o mais antigo. */
  badges: z.array(badgeSchema),
  /** Aceitou aparecer no ranking e nas dúvidas. Desligado até a pessoa aceitar. */
  community: z.boolean(),
  /** Pessoas ajudadas até hoje e quanto vale a próxima ajuda. */
  helped: count,
  nextHelpXp: count,
});
export const profileRequestSchema = z.strictObject({
  country: countrySchema.nullable(),
  community: z.boolean(),
});

export const rankingQuerySchema = z.strictObject({
  language: communityLanguageSchema,
  week: z.enum(['current', 'last']).default('current'),
});
const place = { position: z.number().int().positive(), xp: z.number().int().positive() };
export const rankingResponseSchema = z.strictObject({
  language: communityLanguageSchema,
  week: z.iso.date(),
  weekNumber: z.number().int().min(1).max(53),
  /** Quando a semana vira. */
  endsAt: isoDateTime,
  /** Até 50 lugares. */
  entries: z.array(z.strictObject({ ...place, person: personSchema, me: z.boolean() })).max(50),
  /** O lugar de quem pede, mesmo fora dos 50; `null` sem XP na semana ou sem participar. */
  me: z.strictObject(place).nullable(),
  participating: z.boolean(),
});

/** Uma dúvida ou resposta. A forma; o que é recusado (contato, palavrão) é de `@fluengo/learning`. */
export const postTextSchema = z.string().trim().min(3).max(600).refine(noNul);
const post = {
  id: z.uuid(),
  text: z.string(),
  createdAt: isoDateTime,
  /** `null` se a pessoa deixou de participar. */
  author: personSchema.nullable(),
  mine: z.boolean(),
};
export const answerPostSchema = z.strictObject({
  ...post,
  /** Quem perguntou marcou "me ajudou". */
  helped: z.boolean(),
});
export const questionPostSchema = z.strictObject({ ...post, answers: z.array(answerPostSchema) });

export const questionsQuerySchema = z.strictObject({
  /** Id da última dúvida recebida, para a página seguinte. */
  before: z.uuid().optional(),
});
export const questionsResponseSchema = z.strictObject({
  /** Da mais nova para a mais antiga, 20 por vez. */
  questions: z.array(questionPostSchema).max(20),
  more: z.boolean(),
});
/** `id` nasce no cliente: o reenvio do mesmo pedido não publica duas vezes. */
export const postRequestSchema = z.strictObject({ id: z.uuid(), text: postTextSchema });
export const helpedResponseSchema = z.strictObject({ answer: answerPostSchema });
export const postReportRequestSchema = z.strictObject({
  reason: z.enum(['offensive', 'personal-data', 'spam', 'wrong', 'other']),
});

export const errorReportKindSchema = z.enum(['answer', 'translation', 'audio', 'text', 'other']);
export const errorReportRequestSchema = z.strictObject({
  id: z.uuid(),
  course: courseIdSchema,
  lessonId: storedId,
  lessonVersion: z.string().regex(/^[0-9a-f]{64}$/),
  /** Ausente quando o aviso é da lição inteira. */
  stepId: storedId.optional(),
  kind: errorReportKindSchema,
  note: z.string().trim().max(500).refine(noNul).optional(),
});

/** Painel: só para o papel `admin`. */
export const adminQueueResponseSchema = z.strictObject({
  errors: z.array(
    z.strictObject({
      id: z.uuid(),
      course: courseIdSchema,
      lessonId: text,
      stepId: text.nullable(),
      kind: errorReportKindSchema,
      note: z.string().nullable(),
      createdAt: isoDateTime,
      /** A lição mudou depois do aviso. */
      outdated: z.boolean(),
    }),
  ),
  posts: z.array(
    z.strictObject({
      id: z.uuid(),
      lessonId: text,
      text: z.string(),
      createdAt: isoDateTime,
      hidden: z.boolean(),
      reasons: z.array(postReportRequestSchema.shape.reason),
    }),
  ),
});
/** `createdAt` diz qual mensagem foi lida: o id vem de quem escreve e pode voltar com outro texto. */
export const adminPostRequestSchema = z.strictObject({
  action: z.enum(['keep', 'remove']),
  createdAt: z.iso.datetime(),
});

export type CommunityLanguage = z.infer<typeof communityLanguageSchema>;
export type BadgeKind = z.infer<typeof badgeKindSchema>;
export type Badge = z.infer<typeof badgeSchema>;
export type Person = z.infer<typeof personSchema>;
export type ProfileResponse = z.infer<typeof profileResponseSchema>;
export type ProfileRequest = z.infer<typeof profileRequestSchema>;
export type RankingResponse = z.infer<typeof rankingResponseSchema>;
export type AnswerPost = z.infer<typeof answerPostSchema>;
export type QuestionPost = z.infer<typeof questionPostSchema>;
export type QuestionsResponse = z.infer<typeof questionsResponseSchema>;
export type PostReportReason = z.infer<typeof postReportRequestSchema>['reason'];
export type ErrorReportKind = z.infer<typeof errorReportKindSchema>;
export type ErrorReportRequest = z.infer<typeof errorReportRequestSchema>;
export type AdminQueueResponse = z.infer<typeof adminQueueResponseSchema>;
