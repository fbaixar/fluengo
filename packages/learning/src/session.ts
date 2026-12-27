// Andamento de uma lição: pista, nova tentativa, erros que voltam no fim e retomada.
import {
  lessonSessionSchema,
  type Lesson,
  type LessonSession,
  type Step,
} from '@fluengo/contracts';
import { learningConfig } from './config.ts';
import type { Grade } from './grade.ts';

/** `seen` avança um passo sem exercício; `skipped` só vale para fala. */
export type Submission = Grade | 'skipped' | 'seen';
export type Feedback = 'correct' | 'accent' | 'skipped' | 'seen' | 'hint' | 'explain' | 'ignored';

const isExercise = (step: Step) => !['teach', 'tip', 'dialogue'].includes(step.type);

export function startSession(lesson: Lesson, lessonVersion: string): LessonSession {
  return {
    lessonId: lesson.id,
    lessonVersion,
    queue: lesson.steps.map((step) => step.id),
    attempts: 0,
    records: {},
  };
}

/** Recomeça se o salvo não for desta lição e versão, ou estiver corrompido. */
export function resumeSession(
  lesson: Lesson,
  lessonVersion: string,
  saved: unknown,
): LessonSession {
  const parsed = lessonSessionSchema.safeParse(saved);
  const ids = new Set(lesson.steps.map((step) => step.id));
  if (
    parsed.success &&
    parsed.data.lessonId === lesson.id &&
    parsed.data.lessonVersion === lessonVersion &&
    parsed.data.queue.every((id) => ids.has(id))
  ) {
    return parsed.data;
  }
  return startSession(lesson, lessonVersion);
}

export function currentStep(lesson: Lesson, session: LessonSession): Step | undefined {
  return lesson.steps.find((step) => step.id === session.queue[0]);
}

/** `stepId` evita que um toque duplo responda o passo seguinte. */
export function submit(
  lesson: Lesson,
  session: LessonSession,
  stepId: string,
  grade: Submission,
): { session: LessonSession; feedback: Feedback } {
  const step = currentStep(lesson, session);
  if (!step || step.id !== stepId) return { session, feedback: 'ignored' };
  const fits = isExercise(step)
    ? grade !== 'seen' && (grade !== 'skipped' || step.type === 'speak')
    : grade === 'seen';
  if (!fits) throw new Error(`"${grade}" não vale para o passo "${step.type}".`);

  const rest = session.queue.slice(1);
  if (grade === 'seen') {
    return { session: { ...session, queue: rest, attempts: 0 }, feedback: 'seen' };
  }

  const record = {
    ...(session.records[stepId] ?? { errors: 0, returns: 0, solved: false, skipped: false }),
  };
  const save = (queue: string[], attempts: number, feedback: Feedback) => ({
    session: { ...session, queue, attempts, records: { ...session.records, [stepId]: record } },
    feedback,
  });

  if (grade === 'incorrect') {
    record.errors += 1;
    record.solved = false;
    const attempts = session.attempts + 1;
    if (attempts < learningConfig.lesson.attempts) return save(session.queue, attempts, 'hint');
  } else if (grade === 'skipped') {
    // Pular nunca pesa, mesmo depois de tentativas: microfone ruim é quando mais se pula.
    Object.assign(record, { errors: 0, solved: false, skipped: true });
    return save(rest, 0, 'skipped');
  } else {
    record.solved = true;
  }

  const comesBack = record.errors > 0 && record.returns < learningConfig.lesson.returns;
  if (comesBack) record.returns += 1;
  return save(comesBack ? [...rest, stepId] : rest, 0, grade === 'incorrect' ? 'explain' : grade);
}

/** Passos resolvidos de vez: um item que volta ainda não conta, então a barra nunca recua. */
export function sessionProgress(lesson: Lesson, session: LessonSession) {
  const total = lesson.steps.length;
  return { done: total - session.queue.length, total };
}

export function lessonResult(lesson: Lesson, session: LessonSession) {
  const exercises = lesson.steps.filter(isExercise);
  let firstTry = 0;
  let corrected = 0;
  let missed = 0;
  let skipped = 0;
  const reviewStepIds: string[] = [];
  for (const { id } of exercises) {
    const record = session.records[id];
    if (!record) continue;
    if (record.skipped) {
      skipped += 1;
      continue;
    }
    if (record.errors > 0) reviewStepIds.push(id);
    if (record.solved) {
      if (record.errors === 0) firstTry += 1;
      else corrected += 1;
    } else if (record.errors > 0) missed += 1;
  }
  const answered = firstTry + corrected + missed;
  return {
    completed: session.queue.length === 0,
    exercises: exercises.length,
    firstTry,
    corrected,
    missed,
    skipped,
    /** Acertos de primeira sobre o que foi respondido; pular não entra na conta. */
    accuracy: answered === 0 ? 1 : firstTry / answered,
    reviewStepIds,
  };
}
