import { expect, it } from 'vitest';
import { courseSchema } from '@fluengo/contracts';
import { gradeText } from './grade.ts';
import { sameSpeech } from './speech.ts';
import { languageOf } from './community.ts';
import { fluiDisplayName } from './name.ts';
import { achievementList } from './achievements.ts';

it('aplica os idiomas dos cursos para anglófonos', () => {
  expect(
    courseSchema.safeParse({
      id: 'es-en',
      from: 'en-US',
      locale: 'es-CO',
      title: 'Spanish',
      levels: ['pre-a1'],
    }).success,
  ).toBe(true);
  expect(gradeText('quiero', ['yo quiero'], 'es-en').result).toBe('correct');
  expect(gradeText('preciso', ['eu preciso'], 'pt-en').result).toBe('correct');
  expect(sameSpeech('siete', '7', 'es-en')).toBe(true);
  expect(languageOf('pt-en')).toBe('pt');
  expect(fluiDisplayName(null, 'en-US')).toBe('My-Flui');
  expect(achievementList([], 'en-US')[0]?.title).toBe('First lesson');
});
