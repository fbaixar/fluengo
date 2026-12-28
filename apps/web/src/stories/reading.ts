// Marca de leitura das histórias neste aparelho, separada por dono (visitante ou conta) e por
// curso. Não substitui a conclusão enviada à API: é só o estado visual de nova, em andamento e lida.
import { guestStore } from '../storage/guest.ts';

export type StoryState = 'new' | 'reading' | 'read';

const key = 'fluengo.stories.v1';
type CourseStories = Record<string, 'reading' | 'read'>;
type Journal = Record<string, Record<string, CourseStories>>;
let memory: Journal = {};

function load(): Journal {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Journal;
  } catch {
    return memory;
  }
}

function save(journal: Journal) {
  memory = journal;
  try {
    localStorage.setItem(key, JSON.stringify(journal));
  } catch {
    // Sem armazenamento, a marca vale só nesta página.
  }
}

function doneForGuest(course: string, storyId: string) {
  try {
    return guestStore
      .ledger()
      .some(
        (entry) => entry.kind === 'story' && entry.course === course && entry.storyId === storyId,
      );
  } catch {
    return false;
  }
}

function mine(owner: string, course: string): CourseStories {
  const journal = load();
  const byCourse = journal[owner];
  if (!byCourse || typeof byCourse !== 'object') return {};
  const stories = byCourse[course];
  return stories && typeof stories === 'object' ? stories : {};
}

function store(owner: string, course: string, stories: CourseStories) {
  const journal = load();
  const byCourse =
    journal[owner] && typeof journal[owner] === 'object' && !Array.isArray(journal[owner])
      ? journal[owner]!
      : {};
  save({ ...journal, [owner]: { ...byCourse, [course]: stories } });
}

export function storyState(owner: string, course: string, storyId: string): StoryState {
  const value = mine(owner, course)[storyId];
  if (value === 'read') return 'read';
  if (value === 'reading') return 'reading';
  if (owner === 'guest' && doneForGuest(course, storyId)) return 'read';
  return 'new';
}

export function markStoryOpened(owner: string, course: string, storyId: string) {
  const stories = mine(owner, course);
  if (stories[storyId] === 'read') return;
  store(owner, course, { ...stories, [storyId]: 'reading' });
}

export function markStoryRead(owner: string, course: string, storyId: string) {
  store(owner, course, { ...mine(owner, course), [storyId]: 'read' });
}
