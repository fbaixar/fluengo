import { expect, it } from 'vitest';
import { guestLessonIds } from './guest.ts';

const unit = (...ids: string[]) => ({ lessons: ids.map((id) => ({ id })) });

it('abre ao visitante as duas primeiras lições do curso, mesmo em unidades diferentes', () => {
  expect(guestLessonIds({ units: [unit('a', 'b', 'c'), unit('d')] })).toEqual(['a', 'b']);
  expect(guestLessonIds({ units: [unit('a'), unit('b', 'c')] })).toEqual(['a', 'b']);
  expect(guestLessonIds({ units: [unit('a')] })).toEqual(['a']);
  expect(guestLessonIds({ units: [] })).toEqual([]);
});
