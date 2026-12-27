import { fluiStageSchema, type CourseId, type FluiStage, type ShopItem } from '@fluengo/contracts';
import { learningConfig } from '@fluengo/learning';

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

const courseName = (course: CourseId) => (course === 'en' ? 'inglês' : 'espanhol');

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
    return `${learningConfig.cultureLessons} lições de ${courseName(unlock.course)}`;
  }
  const course: CourseId = unlock.unitId.startsWith('en') ? 'en' : 'es-CO';
  return `Primeira unidade de ${courseName(course)}`;
}

export function nextStage(stage: FluiStage) {
  const next = fluiStageSchema.options[stageIndex(stage) + 1];
  if (!next) return null;
  return { label: stageLabels[next], xp: learningConfig.stages[next] };
}
