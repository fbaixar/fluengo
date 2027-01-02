// XP, sementes e dias de estudo. Cada lançamento é definitivo: nada é recalculado depois,
// então XP só aumenta mesmo com evento atrasado ou troca de fuso.
import { courseLocales, type CourseId, type LedgerEntry, type ShopItem } from '@fluengo/contracts';
import { localDay, weekStart } from './calendar.ts';
import { learningConfig } from './config.ts';
import { reachedStage } from './stage.ts';

export type StudyEvent = { eventId: string; occurredAt: string; course: CourseId } & (
  | { kind: 'lesson'; lessonId: string }
  | { kind: 'review'; itemId: string }
  | { kind: 'story'; storyId: string }
);
export interface StudyContext {
  /** Fuso da pessoa no momento em que o evento é registrado. */
  timeZone: string;
  /** Passe só as lições publicadas agora: uma lição retirada deixa de ser exigida. */
  units: readonly { id: string; course: CourseId; lessons: readonly string[] }[];
  items: readonly ShopItem[];
}

type Study = Extract<LedgerEntry, { kind: 'lesson' | 'review' | 'story' }>;
const isStudy = (entry: LedgerEntry): entry is Study =>
  entry.kind === 'lesson' || entry.kind === 'review' || entry.kind === 'story';

export function totals(ledger: readonly LedgerEntry[]) {
  let xp = 0;
  let seeds = 0;
  for (const entry of ledger) {
    if (isStudy(entry) || entry.kind === 'help') {
      xp += entry.xp;
      seeds += entry.seeds;
    } else if (entry.kind === 'buy') seeds -= entry.cost;
  }
  return { xp, seeds };
}

export function studyDays(ledger: readonly LedgerEntry[]): string[] {
  return [...new Set(ledger.filter(isStudy).map((entry) => entry.day))].sort();
}

export function weekProgress(days: readonly string[], today: string, goal: number) {
  const start = weekStart(today);
  const count = new Set(days.filter((day) => weekStart(day) === start)).size;
  return { days: count, goal, reached: count >= goal };
}

function xpFor(study: Study[], event: StudyEvent, day: string): number {
  const { xp } = learningConfig;
  if (event.kind === 'story') {
    return study.some((e) => e.kind === 'story' && e.storyId === event.storyId) ? 0 : xp.story;
  }
  if (event.kind === 'review') {
    const today = study.filter((e) => e.kind === 'review' && e.day === day && e.xp > 0);
    return today.length < xp.reviewsPerDay ? xp.review : 0;
  }
  const lessons = study.filter((e) => e.kind === 'lesson');
  if (!lessons.some((e) => e.lessonId === event.lessonId)) return xp.lessonFirst;
  // Repetição é a lição que já estava no livro; a primeira de cada uma não conta no limite.
  const seen = new Set<string>();
  let repeats = 0;
  for (const entry of lessons) {
    if (seen.has(entry.lessonId) && entry.day === day && entry.xp > 0) repeats += 1;
    seen.add(entry.lessonId);
  }
  return repeats < xp.repeatsPerDay ? xp.lessonRepeat : 0;
}

/**
 * Unidade completa e ainda sem bônus, conferida a cada lição (a desta lição primeiro). Assim,
 * retirar uma lição não prende o bônus: ele sai na próxima lição, uma vez por unidade.
 */
function completedUnit(study: Study[], event: StudyEvent, { units }: StudyContext) {
  if (event.kind !== 'lesson') return undefined;
  const done = new Set(study.flatMap((e) => (e.kind === 'lesson' ? [e.lessonId] : [])));
  done.add(event.lessonId);
  const paid = new Set(study.flatMap((e) => (e.kind === 'lesson' ? [e.completedUnitId] : [])));
  const ready = units.filter(
    (unit) =>
      !paid.has(unit.id) && unit.lessons.length > 0 && unit.lessons.every((id) => done.has(id)),
  );
  return ready.find((unit) => unit.lessons.includes(event.lessonId)) ?? ready[0];
}

/** Evento com `eventId` já lançado não soma de novo; usado por outro tipo, é conflito. */
export function recordStudy(
  ledger: readonly LedgerEntry[],
  event: StudyEvent,
  context: StudyContext,
):
  | { ok: true; ledger: LedgerEntry[]; entry: LedgerEntry; duplicate: boolean }
  | { ok: false; reason: 'conflict' } {
  const existing = ledger.find((entry) => entry.eventId === event.eventId);
  if (existing) {
    if (existing.kind !== event.kind) return { ok: false, reason: 'conflict' };
    return { ok: true, ledger: [...ledger], entry: existing, duplicate: true };
  }
  const study = ledger.filter(isStudy);
  const day = localDay(event.occurredAt, context.timeZone);
  const xp = xpFor(study, event, day);
  const before = totals(ledger).xp;
  const { xpPerSeed, unitBonus } = learningConfig.seeds;
  let seeds = Math.floor((before + xp) / xpPerSeed) - Math.floor(before / xpPerSeed);

  const unit = completedUnit(study, event, context);
  if (unit) seeds += unitBonus;

  const days = new Set(study.map((e) => e.day));
  const newDay = !days.has(day);
  days.add(day);
  const reached = newDay ? learningConfig.milestones.filter((m) => m.studyDays === days.size) : [];
  for (const milestone of reached) seeds += milestone.seeds;

  const lessonIds = new Set(
    study.flatMap((e) => (e.kind === 'lesson' && e.course === event.course ? [e.lessonId] : [])),
  );
  if (event.kind === 'lesson') lessonIds.add(event.lessonId);

  const owned = new Set(study.flatMap((e) => e.grants));
  const grants = context.items
    .filter(({ id, unlock }) => {
      if (!unlock || owned.has(id)) return false;
      if (unlock.type === 'unit') return unlock.unitId === unit?.id;
      if (unlock.type === 'milestone') return reached.some((m) => m.id === unlock.milestoneId);
      // Os cursos para quem fala inglês ou italiano herdam o prêmio do curso do mesmo idioma.
      const here = courseLocales[event.course];
      const sameReward =
        unlock.course === event.course ||
        ((here.from === 'en-US' || here.from === 'it-IT') &&
          courseLocales[unlock.course].locale === here.locale);
      return sameReward && lessonIds.size >= learningConfig.cultureLessons;
    })
    .map((item) => item.id);

  const hatched = event.kind === 'lesson' || study.some((e) => e.kind === 'lesson');
  const common = {
    eventId: event.eventId,
    occurredAt: event.occurredAt,
    course: event.course,
    day,
    xp,
    seeds,
    stage: reachedStage(study, before + xp, hatched),
    grants,
    milestones: reached.map((m) => m.id as string),
  };
  const entry: LedgerEntry =
    event.kind === 'lesson'
      ? {
          ...common,
          kind: 'lesson',
          lessonId: event.lessonId,
          ...(unit && { completedUnitId: unit.id }),
        }
      : event.kind === 'review'
        ? { ...common, kind: 'review', itemId: event.itemId }
        : { ...common, kind: 'story', storyId: event.storyId };
  return { ok: true, ledger: [...ledger, entry], entry, duplicate: false };
}
