import { expect, it } from 'vitest';
import { courseSchema } from '@fluengo/contracts';
import { gradeText } from './grade.ts';
import { sameSpeech } from './speech.ts';
import { languageOf } from './community.ts';
import { fluiDisplayName } from './name.ts';
import { achievementList } from './achievements.ts';
import { recordStudy } from './progress.ts';
import { shopCatalog } from './shop.ts';
import type { CourseId, LedgerEntry } from '@fluengo/contracts';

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

const culture = new Set(
  shopCatalog.filter((item) => item.unlock?.type === 'culture').map((item) => item.id),
);

function cultureRewards(course: CourseId): string[] {
  const ledger: LedgerEntry[] = [];
  for (let i = 0; i < 8; i++) {
    const result = recordStudy(
      ledger,
      {
        eventId: `${course}-${i}`,
        kind: 'lesson',
        course,
        lessonId: `${course}-${i}`,
        occurredAt: '2026-12-01T12:00:00Z',
      },
      { timeZone: 'UTC', units: [], items: shopCatalog },
    );
    if (!result.ok) throw new Error(result.reason);
    ledger.push(result.entry);
  }
  return ledger
    .flatMap((entry) => ('grants' in entry ? entry.grants : []))
    .filter((id) => culture.has(id));
}

it('dá o prêmio do curso também a quem fala inglês, sem mudar os cursos antigos', () => {
  expect(cultureRewards('es-en')).toEqual(cultureRewards('es-CO'));
  expect(cultureRewards('pt-en')).toEqual(cultureRewards('pt-BR'));
  expect(cultureRewards('en')).not.toEqual([]);
  expect(cultureRewards('en-es').filter((id) => cultureRewards('en').includes(id))).toEqual([]);
});
