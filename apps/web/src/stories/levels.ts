import { copy } from '../language/messages/stories.ts';
import type { StorySummary } from '@fluengo/contracts';

export const levelName: Record<StorySummary['level'], string> = {
  get 'pre-a1'() {
    return copy().preA;
  },
  a1: 'A1',
  a2: 'A2',
  b1: 'B1',
  b2: 'B2',
  c1: 'C1',
};
