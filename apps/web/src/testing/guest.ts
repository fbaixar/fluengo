// O que o visitante fez, direto na fila: é o que as telas enfileiram e o que a versão anterior
// deixou no navegador.
import type { Answer } from '@fluengo/contracts';
import { createGuestStore, uuid, type GuestStore } from '../storage/guest.ts';

type Lesson = { lessonId: string; lessonVersion: string };

export function completeLesson(store: GuestStore, lesson: Lesson, visit: string | null = null) {
  const { lessonId, lessonVersion } = lesson;
  const eventId = uuid();
  const occurredAt = new Date().toISOString();
  store.add({ kind: 'lessonCompleted', eventId, occurredAt, lessonId, lessonVersion }, visit);
  return eventId;
}

export function recordAnswer(
  store: GuestStore,
  answer: Lesson & { stepId: string; answer: Answer },
  visit: string | null = null,
) {
  const eventId = uuid();
  const occurredAt = new Date().toISOString();
  store.add({ kind: 'answer', eventId, occurredAt, ...answer }, visit);
  return eventId;
}

/** A fila do visitante com atalhos para estudar. */
export function testGuest(storage?: Storage, now?: () => Date) {
  const store = createGuestStore(storage, now);
  return {
    ...store,
    recordAnswer: (answer: Parameters<typeof recordAnswer>[1]) => recordAnswer(store, answer),
    completeLesson: (lesson: Lesson) => completeLesson(store, lesson),
  };
}
