// Fases do Flui. A fase alcançada fica gravada no livro e nunca regride.
import { fluiStageSchema, type FluiStage, type LedgerEntry } from '@fluengo/contracts';
import { learningConfig, type LearningConfig } from './config.ts';

const order = fluiStageSchema.options;

export const stageRank = (stage: FluiStage) => order.indexOf(stage);

export function stageFor(
  xp: number,
  hatched: boolean,
  config: LearningConfig = learningConfig,
): FluiStage {
  if (!hatched) return 'ovo';
  return order.findLast((stage) => xp >= config.stages[stage]) ?? 'ovo';
}

/** A maior entre a fase pelo XP e as já gravadas. */
export function reachedStage(
  ledger: readonly LedgerEntry[],
  xp: number,
  hatched: boolean,
  config: LearningConfig = learningConfig,
): FluiStage {
  let best = stageFor(xp, hatched, config);
  for (const entry of ledger) {
    if ('stage' in entry && stageRank(entry.stage) > stageRank(best)) best = entry.stage;
  }
  return best;
}
