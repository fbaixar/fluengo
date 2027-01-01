import { expect, it } from 'vitest';
import { studyStreak } from './calendar.ts';
it('counts distinct consecutive days through the requested date', () => {
  const days = ['2024-03-01', '2024-02-29', '2024-02-29', '2024-02-27'];
  expect(studyStreak(days, '2024-03-01')).toBe(2);
  expect(studyStreak(days, '2024-03-02')).toBe(0);
});
