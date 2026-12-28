// Marca de leitura das histórias neste aparelho, separada por dono (visitante ou conta).
// Não substitui a conclusão enviada à API: é só o estado visual de nova, em andamento e lida.
import { guestStore } from '../storage/guest.ts';

export type StoryState = 'new' | 'reading' | 'read';

const key = 'fluengo.stories.v1';
type Journal = Record<string, Record<string, 'reading' | 'read'>>;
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

function doneForGuest(storyId: string) {
  try {
    return guestStore.ledger().some((entry) => entry.kind === 'story' && entry.storyId === storyId);
  } catch {
    return false;
  }
}

export function storyState(owner: string, storyId: string): StoryState {
  const mine = load()[owner];
  const value = mine && typeof mine === 'object' ? mine[storyId] : undefined;
  if (value === 'read') return 'read';
  if (value === 'reading') return 'reading';
  if (owner === 'guest' && doneForGuest(storyId)) return 'read';
  return 'new';
}

export function markStoryOpened(owner: string, storyId: string) {
  const journal = load();
  const mine = journal[owner] && typeof journal[owner] === 'object' ? journal[owner]! : {};
  if (mine[storyId] === 'read') return;
  save({ ...journal, [owner]: { ...mine, [storyId]: 'reading' } });
}

export function markStoryRead(owner: string, storyId: string) {
  const journal = load();
  const mine = journal[owner] && typeof journal[owner] === 'object' ? journal[owner]! : {};
  save({ ...journal, [owner]: { ...mine, [storyId]: 'read' } });
}
