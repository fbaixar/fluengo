// Conquistas calculadas a partir do livro; nada é guardado à parte.
import type { LedgerEntry, LearnerLocale } from '@fluengo/contracts';
import {
  achievementTitlesIt,
  achievementTitlesEn,
  achievementTitlesEs,
  learningConfig,
} from './config.ts';

type Metric = (typeof learningConfig.achievements)[number]['metric'];

export function achievementList(ledger: readonly LedgerEntry[], locale: LearnerLocale = 'pt-BR') {
  const lessons = new Set<string>();
  const units = new Set<string>();
  const stories = new Set<string>();
  const days = new Set<string>();
  let reviews = 0;
  let xp = 0;
  for (const entry of ledger) {
    if (entry.kind === 'help') xp += entry.xp;
    if (entry.kind !== 'lesson' && entry.kind !== 'review' && entry.kind !== 'story') continue;
    days.add(entry.day);
    xp += entry.xp;
    if (entry.kind === 'review') reviews += 1;
    else if (entry.kind === 'story') stories.add(entry.storyId);
    else {
      lessons.add(entry.lessonId);
      if (entry.completedUnitId) units.add(entry.completedUnitId);
    }
  }
  const counts: Record<Metric, number> = {
    lessons: lessons.size,
    units: units.size,
    stories: stories.size,
    studyDays: days.size,
    reviews,
    xp,
  };
  return learningConfig.achievements.map(({ id, title, metric, target }) => ({
    id,
    title:
      locale === 'it-IT'
        ? achievementTitlesIt[id]
        : locale === 'en-US'
          ? achievementTitlesEn[id]
          : locale === 'es-CO'
            ? achievementTitlesEs[id]
            : title,
    current: Math.min(counts[metric], target),
    target,
    unlocked: counts[metric] >= target,
  }));
}

/** As três mais perto de sair, no formato de `progressResponseSchema`. */
export function nextAchievements(ledger: readonly LedgerEntry[], locale: LearnerLocale = 'pt-BR') {
  return achievementList(ledger, locale)
    .filter((item) => !item.unlocked)
    .sort((a, b) => b.current / b.target - a.current / a.target)
    .slice(0, 3)
    .map(({ id, title, current, target }) => ({ id, title, current, target }));
}
