import type { AccountExport, SessionResponse, User } from '@fluengo/contracts';

export const requestId = 'r'.repeat(43);
export const otherRequestId = 's'.repeat(43);
export const codeRequested = {
  requestId,
  expiresInSeconds: 900 as const,
};
export const otherCodeRequested = {
  requestId: otherRequestId,
  expiresInSeconds: 900 as const,
};
export const user: User = {
  id: '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f',
  email: 'ana@example.com',
  role: 'user',
};
export const session: SessionResponse = { user };
export const exported: AccountExport = {
  exportedAt: '2026-12-27T12:00:00Z',
  user,
  events: [],
  studyDays: ['2026-12-27'],
  weeklyGoals: [{ course: 'en', days: 4 }],
  reviewCards: [],
  timeZone: 'America/Sao_Paulo',
};

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
