import { copy } from '../language/messages/flui.ts';
import { fluiStageSchema, type FluiStage, type ShopItem } from '@fluengo/contracts';
import { learningConfig } from '@fluengo/learning';
import { courseIdFromPrefix, targetLanguageName } from '../language/course.ts';

/** A ordem das fases é a do contrato, a mesma usada pelas regras de learning. */
export const stageIndex = (stage: FluiStage) => fluiStageSchema.options.indexOf(stage);

export const stageLabels: Record<FluiStage, string> = {
  get ovo() {
    return copy().ovo;
  },
  get filhote() {
    return copy().filhote;
  },
  get jovem() {
    return copy().jovem;
  },
  get adulto() {
    return copy().adulto;
  },
  get guardiao() {
    return copy().guardiaoDaFloresta;
  },
};

export const reactionLabels: Record<string, string> = {
  get piscadela() {
    return copy().piscadela;
  },
  get danca() {
    return copy().danca;
  },
  get abraco() {
    return copy().abraco;
  },
  get cambalhota() {
    return copy().cambalhota;
  },
};

export type UnlockReason = NonNullable<ShopItem['unlock']>;

/** Texto curto do motivo pelo qual o item é ganho, sempre a partir das regras do pacote learning. */
export function unlockReason(unlock: UnlockReason): string {
  if (unlock.type === 'milestone') {
    const days = learningConfig.milestones.find(
      (item) => item.id === unlock.milestoneId,
    )?.studyDays;
    return days ? copy().diasDeEstudo(days) : copy().marcoDeEstudo;
  }
  if (unlock.type === 'culture') {
    return copy().licoesDe(learningConfig.cultureLessons, targetLanguageName(unlock.course));
  }
  const course = courseIdFromPrefix(unlock.unitId) ?? 'en';
  return copy().primeiraUnidadeDe(targetLanguageName(course));
}

export function nextStage(stage: FluiStage) {
  const next = fluiStageSchema.options[stageIndex(stage) + 1];
  if (!next) return null;
  return { label: stageLabels[next], xp: learningConfig.stages[next] };
}
