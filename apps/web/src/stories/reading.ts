// Marca de leitura das histórias neste aparelho, separada por dono (visitante ou conta) e por
// curso. Não substitui a conclusão enviada à API: é só o estado visual de nova, em andamento e lida.
import { guestStore } from '../storage/guest.ts';

export type StoryState = 'new' | 'reading' | 'read';

const key = 'fluengo.stories.v1';
type CourseStories = Record<string, 'reading' | 'read'>;
type Journal = Record<string, Record<string, CourseStories>>;
let memory: Journal = {};

function load(): Journal {
  if (typeof window === 'undefined') return memory;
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
  if (typeof window === 'undefined') return;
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

function validMarks(value: unknown): Record<string, CourseStories> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, CourseStories> = {};
  for (const [course, stories] of Object.entries(value)) {
    if (!stories || typeof stories !== 'object' || Array.isArray(stories)) continue;
    const clean: CourseStories = {};
    for (const [storyId, mark] of Object.entries(stories)) {
      if (mark === 'read' || mark === 'reading') clean[storyId] = mark;
    }
    if (Object.keys(clean).length) out[course] = clean;
  }
  return out;
}

function mergeMarks(
  base: Record<string, CourseStories>,
  incoming: Record<string, CourseStories>,
): Record<string, CourseStories> {
  const out: Record<string, CourseStories> = {};
  for (const [course, stories] of Object.entries(base)) out[course] = { ...stories };
  for (const [course, stories] of Object.entries(incoming)) {
    const target = { ...(out[course] ?? {}) };
    for (const [storyId, mark] of Object.entries(stories)) {
      if (target[storyId] === 'read') continue;
      if (mark === 'read' || target[storyId] === undefined) target[storyId] = mark;
    }
    if (Object.keys(target).length) out[course] = target;
  }
  return out;
}

/**
 * Move as marcas do visitante, uma única vez, para a mesma conta que fica dona do progresso do
 * visitante; apaga `guest` na mesma gravação. Se a conta já tiver marcas, as duas se unem sem
 * rebaixar uma história lida.
 */
export function carryGuestStories(owner: string) {
  if (owner === 'guest') return;
  const journal = load();
  if (!('guest' in journal)) return;
  const guest = validMarks(journal.guest);
  const next = { ...journal };
  delete next.guest;
  if (Object.keys(guest).length > 0) {
    next[owner] = mergeMarks(validMarks(journal[owner]), guest);
  }
  save(next);
}

/** Limpa só as marcas do visitante; as contas continuam com as suas. */
export function clearGuestStories() {
  const journal = load();
  if (!('guest' in journal)) return;
  const next = { ...journal };
  delete next.guest;
  save(next);
}
