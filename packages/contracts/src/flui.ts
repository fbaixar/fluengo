// Flui: fases, loja e o livro de lançamentos de onde saem XP, sementes e posses.
import { z } from 'zod';
import { courseIdSchema, text } from './content.ts';

export const fluiStageSchema = z.enum(['ovo', 'filhote', 'jovem', 'adulto', 'guardiao']);
export const shopCategorySchema = z.enum([
  'comida',
  'chapeu',
  'oculos',
  'pescoco',
  'asas',
  'ninho',
]);
/** Faixa de preço. O valor em sementes fica na configuração de `@fluengo/learning`. */
export const priceTierSchema = z.enum(['lanche', 'refeicao', 'comum', 'especial', 'raro']);

/** Itens que só se ganham, sem compra. */
export const unlockSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('unit'), unitId: text }),
  z.strictObject({ type: z.literal('milestone'), milestoneId: text }),
  z.strictObject({ type: z.literal('culture'), course: courseIdSchema }),
]);

export const shopItemSchema = z
  .strictObject({
    id: text,
    category: shopCategorySchema,
    name: text,
    description: text,
    /** Tema de um dos cursos, quando houver. */
    course: courseIdSchema.optional(),
    minStage: fluiStageSchema,
    price: priceTierSchema.optional(),
    /** Conquista exigida para comprar. */
    achievementId: text.optional(),
    unlock: unlockSchema.optional(),
  })
  .refine((item) => (item.price === undefined) !== (item.unlock === undefined), {
    message: 'o item tem preço ou é ganho, nunca os dois',
  })
  .refine((item) => item.category !== 'comida' || item.price !== undefined, {
    message: 'comida é sempre comprada',
  });

export const shopCatalogSchema = z.strictObject({ items: z.array(shopItemSchema).min(1) });

/**
 * Parte do nome escolhida pela pessoa, já normalizada; o sufixo "-Flui" é só de exibição.
 * Privada até a pessoa aceitar participar da comunidade (`profileRequestSchema.community`);
 * aí aparece no ranking e nas dúvidas. Aqui vai a forma; a lista de palavras recusadas fica em `@fluengo/learning`.
 */
export const fluiNameSchema = z
  .string()
  .regex(/^(?=[\p{Script=Latin} -]{2,12}$)\p{Script=Latin}+(?:[ -]\p{Script=Latin}+)*$/u)
  .refine((name) => !/^flui(?:[ -]flui)*$/i.test(name), {
    message: 'falta o nome antes do sufixo',
  });

const eventId = text;
const occurredAt = z.iso.datetime({ offset: true });
const amount = z.number().int().nonnegative();
const base = { eventId, occurredAt, day: z.iso.date() };
/** O que uma atividade de estudo rendeu. `seeds` já inclui os bônus. */
const study = {
  ...base,
  course: courseIdSchema,
  xp: amount,
  seeds: amount,
  stage: fluiStageSchema,
  /** Itens ganhos nesta atividade. */
  grants: z.array(text),
  /** Marcos de dias alcançados nesta atividade. */
  milestones: z.array(text),
};

export const ledgerEntrySchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...study,
    kind: z.literal('lesson'),
    lessonId: text,
    /** Unidade concluída por esta lição (o bônus sai uma vez só). */
    completedUnitId: text.optional(),
  }),
  z.strictObject({ ...study, kind: z.literal('review'), itemId: text }),
  z.strictObject({ ...study, kind: z.literal('story'), storyId: text }),
  /** Resposta marcada como "me ajudou"; o `eventId` sai do id dela. Não é dia de estudo. */
  z.strictObject({
    ...base,
    kind: z.literal('help'),
    course: courseIdSchema,
    xp: amount,
    seeds: amount,
  }),
  z.strictObject({ ...base, kind: z.literal('buy'), itemId: text, cost: amount }),
  z.strictObject({ ...base, kind: z.literal('feed'), itemId: text, affection: amount }),
  z.strictObject({ ...base, kind: z.literal('name'), name: fluiNameSchema }),
  z.strictObject({
    ...base,
    kind: z.literal('wear'),
    category: shopCategorySchema,
    /** `null` tira o que estiver vestido. */
    itemId: text.nullable(),
  }),
]);

export type FluiStage = z.infer<typeof fluiStageSchema>;
export type ShopCategory = z.infer<typeof shopCategorySchema>;
export type PriceTier = z.infer<typeof priceTierSchema>;
export type ShopItem = z.infer<typeof shopItemSchema>;
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;
