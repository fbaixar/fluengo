import type { Lesson } from '@fluengo/contracts';
import { describe, expect, it } from 'vitest';
import {
  currentStep,
  lessonResult,
  resumeSession,
  sessionProgress,
  startSession,
  submit,
} from './session.ts';

const help = { hint: 'pista', explain: 'porque' };
const lesson: Lesson = {
  id: 'l1',
  unitId: 'u1',
  order: 1,
  title: 't',
  goal: 'g',
  minutes: 4,
  review: 'draft',
  vocabulary: [],
  steps: [
    { id: 's01', type: 'teach', target: 'hi', pt: 'oi' },
    { id: 's02', type: 'type', pt: 'oi', accepted: ['hi'], ...help },
    { id: 's03', type: 'speak', target: 'hi', pt: 'oi', ...help },
    { id: 's04', type: 'type', pt: 'tchau', accepted: ['bye'], ...help },
  ],
};
const version = 'a'.repeat(64);
type Grade = Parameters<typeof submit>[3];

/** Responde em sequência o passo atual. */
function play(...grades: Grade[]) {
  let session = startSession(lesson, version);
  const feedback: string[] = [];
  for (const grade of grades) {
    const out = submit(lesson, session, currentStep(lesson, session)!.id, grade);
    session = out.session;
    feedback.push(out.feedback);
  }
  return { session, feedback };
}

describe('sessão de lição', () => {
  it('avança por todos os passos e conclui', () => {
    const { session, feedback } = play('seen', 'correct', 'correct', 'accent');
    expect(feedback).toEqual(['seen', 'correct', 'correct', 'accent']);
    expect(currentStep(lesson, session)).toBeUndefined();
    expect(lessonResult(lesson, session)).toEqual({
      completed: true,
      exercises: 3,
      firstTry: 3,
      corrected: 0,
      missed: 0,
      skipped: 0,
      accuracy: 1,
      reviewStepIds: [],
    });
  });

  it('dá pista no primeiro erro e explica no segundo, levando o item ao fim', () => {
    const { session, feedback } = play('seen', 'incorrect', 'incorrect');
    expect(feedback.slice(1)).toEqual(['hint', 'explain']);
    expect(session.queue).toEqual(['s03', 's04', 's02']);
  });

  it('item corrigido depois da pista também volta no fim, uma vez só', () => {
    const { session } = play('seen', 'incorrect', 'correct');
    expect(session.queue).toEqual(['s03', 's04', 's02']);
    const end = play('seen', 'incorrect', 'correct', 'correct', 'correct', 'correct').session;
    expect(lessonResult(lesson, end)).toMatchObject({
      completed: true,
      firstTry: 2,
      corrected: 1,
      reviewStepIds: ['s02'],
    });
  });

  it('errar de novo na volta encerra o item sem laço infinito', () => {
    const { session } = play(
      'seen',
      'incorrect',
      'incorrect',
      'correct',
      'correct',
      'incorrect',
      'incorrect',
    );
    expect(session.queue).toEqual([]);
    expect(lessonResult(lesson, session)).toMatchObject({ completed: true, missed: 1 });
  });

  it('pular fala não volta, não conta como erro nem baixa o aproveitamento', () => {
    const { session } = play('seen', 'correct', 'skipped', 'correct');
    expect(lessonResult(lesson, session)).toMatchObject({
      completed: true,
      skipped: 1,
      missed: 0,
      accuracy: 1,
      reviewStepIds: [],
    });
  });

  it.each<[string, Grade[]]>([
    ['depois da pista', ['seen', 'correct', 'incorrect', 'skipped', 'correct']],
    [
      'na volta, depois de dois erros',
      ['seen', 'correct', 'incorrect', 'incorrect', 'correct', 'skipped'],
    ],
    [
      'na volta, depois de corrigido',
      ['seen', 'correct', 'incorrect', 'correct', 'correct', 'skipped'],
    ],
  ])('pular a fala %s nunca conta como erro', (_label, grades) => {
    const { session } = play(...grades);
    expect(lessonResult(lesson, session)).toMatchObject({
      completed: true,
      firstTry: 2,
      corrected: 0,
      missed: 0,
      skipped: 1,
      accuracy: 1,
      reviewStepIds: [],
    });
  });

  it('só a fala pode ser pulada e só teach avança sem resposta', () => {
    const start = startSession(lesson, version);
    expect(() => submit(lesson, start, 's01', 'correct')).toThrow();
    const next = submit(lesson, start, 's01', 'seen').session;
    expect(() => submit(lesson, next, 's02', 'skipped')).toThrow();
    expect(() => submit(lesson, next, 's02', 'seen')).toThrow();
  });

  it('ignora resposta repetida de um passo que já passou', () => {
    const { session } = play('seen', 'correct');
    const again = submit(lesson, session, 's02', 'incorrect');
    expect(again).toEqual({ session, feedback: 'ignored' });
  });

  it('o andamento nunca regride quando um item volta', () => {
    const before = play('seen', 'incorrect').session;
    const after = play('seen', 'incorrect', 'incorrect').session;
    expect(sessionProgress(lesson, before)).toEqual({ done: 1, total: 4 });
    expect(sessionProgress(lesson, after)).toEqual({ done: 1, total: 4 });
  });

  it('retoma a sessão salva da mesma versão', () => {
    const saved = JSON.parse(JSON.stringify(play('seen', 'incorrect').session));
    expect(resumeSession(lesson, version, saved)).toEqual(saved);
  });

  it('recomeça se a versão mudou ou o salvo está corrompido', () => {
    const saved = play('seen').session;
    const fresh = startSession(lesson, 'b'.repeat(64));
    expect(resumeSession(lesson, 'b'.repeat(64), saved)).toEqual(fresh);
    expect(resumeSession(lesson, version, { queue: 3 })).toEqual(startSession(lesson, version));
    expect(resumeSession(lesson, version, { ...saved, queue: ['s99'] })).toEqual(
      startSession(lesson, version),
    );
  });
});
