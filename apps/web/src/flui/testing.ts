import type { FluiResponse, FluiStage, LedgerEntry, ShopResponse } from '@fluengo/contracts';
import { fluiState } from '@fluengo/learning';
import { shopFromLedger } from './shopModel.ts';

export const occurredAt = '2026-01-01T12:00:00.000Z';

export function lessonEntry(
  overrides: {
    xp?: number;
    seeds?: number;
    stage?: FluiStage;
    grants?: string[];
    lessonId?: string;
    eventId?: string;
  } = {},
): LedgerEntry {
  return {
    kind: 'lesson',
    eventId: overrides.eventId ?? '11111111-1111-4111-8111-111111111111',
    occurredAt,
    day: '2026-01-01',
    course: 'en',
    xp: overrides.xp ?? 20,
    seeds: overrides.seeds ?? 20,
    stage: overrides.stage ?? 'filhote',
    grants: overrides.grants ?? [],
    milestones: [],
    lessonId: overrides.lessonId ?? 'en-pre-a1-u01-l01',
  };
}

export function fluiFrom(ledger: readonly LedgerEntry[]): FluiResponse {
  return fluiState(ledger);
}

export function shopFrom(ledger: readonly LedgerEntry[]): ShopResponse {
  return shopFromLedger(ledger, occurredAt);
}

export function fluiFixture(overrides: Partial<FluiResponse> = {}): FluiResponse {
  return {
    xp: 20,
    seeds: 20,
    stage: 'filhote',
    name: null,
    displayName: 'Meu-Flui',
    affection: 0,
    reactions: [],
    owned: [],
    food: {},
    wearing: {},
    ...overrides,
  };
}
