import { describe, expect, it } from 'vitest';
import { createGuestStore } from '../storage/guest.ts';
import { version } from '../testing/lesson.ts';
import { memoryStorage } from '../testing/memory.ts';
import { guestSource } from './source.ts';

const vocabulary = (course: 'en' | 'pt-BR') => [
  {
    id: `${course}-v1`,
    target: course === 'en' ? 'hello' : 'oi',
    pt: course === 'en' ? 'olá' : 'hola',
    example: course === 'en' ? 'Hello!' : 'Oi!',
    examplePt: course === 'en' ? 'Olá!' : '¡Hola!',
  },
];

describe('progresso do visitante separado por curso', () => {
  it('conclui e revê cada curso sem misturar lições, palavras ou revisão', async () => {
    let now = new Date('2026-03-01T12:00:00.000Z');
    const store = createGuestStore(memoryStorage(), () => now);
    const source = guestSource(store);
    for (const course of ['en', 'pt-BR'] as const) {
      store.completeLesson({
        course,
        lessonId: `${course}-pre-a1-u01-l01`,
        lessonVersion: version,
        units: [],
        vocabulary: vocabulary(course),
      });
    }
    expect(store.completedLessonIds('en')).toEqual(['en-pre-a1-u01-l01']);
    expect(store.completedLessonIds('pt-BR')).toEqual(['pt-BR-pre-a1-u01-l01']);
    expect(await source.completedLessonIds('en')).toEqual(['en-pre-a1-u01-l01']);
    expect(await source.completedLessonIds('pt-BR')).toEqual(['pt-BR-pre-a1-u01-l01']);
    expect((await source.words('en')).map((word) => word.id)).toEqual(['en-v1']);
    expect((await source.words('pt-BR')).map((word) => word.id)).toEqual(['pt-BR-v1']);
    expect(await source.reviewQueue('en')).toEqual([]);
    expect(await source.reviewQueue('pt-BR')).toEqual([]);

    now = new Date('2026-03-02T12:00:00.000Z');
    expect((await source.reviewQueue('en')).map((item) => item.itemId)).toEqual(['en-v1']);
    expect((await source.reviewQueue('pt-BR')).map((item) => item.itemId)).toEqual(['pt-BR-v1']);

    const request = {
      eventId: crypto.randomUUID(),
      itemId: 'en-v1',
      text: 'hello',
      occurredAt: now.toISOString(),
    };
    expect((await source.submitReview(request)).result).toBe('correct');
    expect(await source.reviewQueue('en')).toEqual([]);
    expect((await source.reviewQueue('pt-BR')).map((item) => item.itemId)).toEqual(['pt-BR-v1']);
  });
});
