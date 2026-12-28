import { fluiStageSchema, type FluiStage, type ShopItem } from '@fluengo/contracts';
import { learningConfig } from '@fluengo/learning';
import { courseIdFromPrefix, targetLanguageName } from '../language/course.ts';

/** A ordem das fases é a do contrato, a mesma usada pelas regras de learning. */
export const stageIndex = (stage: FluiStage) => fluiStageSchema.options.indexOf(stage);

export const stageLabels: Record<FluiStage, string> = {
  ovo: 'Ovo',
  filhote: 'Filhote',
  jovem: 'Jovem',
  adulto: 'Adulto',
  guardiao: 'Guardião da Floresta',
};

export const reactionLabels: Record<string, string> = {
  piscadela: 'Piscadela',
  danca: 'Dança',
  abraco: 'Abraço',
  cambalhota: 'Cambalhota',
};

export type UnlockReason = NonNullable<ShopItem['unlock']>;

/** Texto curto do motivo pelo qual o item é ganho, sempre a partir das regras do pacote learning. */
export function unlockReason(unlock: UnlockReason): string {
  if (unlock.type === 'milestone') {
    const days = learningConfig.milestones.find(
      (item) => item.id === unlock.milestoneId,
    )?.studyDays;
    return days ? `${days} dias de estudo` : 'Marco de estudo';
  }
  if (unlock.type === 'culture') {
    return `${learningConfig.cultureLessons} lições de ${targetLanguageName(unlock.course)}`;
  }
  const course = courseIdFromPrefix(unlock.unitId) ?? 'en';
  return `Primeira unidade de ${targetLanguageName(course)}`;
}

export function nextStage(stage: FluiStage) {
  const next = fluiStageSchema.options[stageIndex(stage) + 1];
  if (!next) return null;
  return { label: stageLabels[next], xp: learningConfig.stages[next] };
}
