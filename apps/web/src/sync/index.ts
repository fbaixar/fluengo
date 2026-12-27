// Ponto de entrada do envio do progresso guardado no aparelho.
export { createSync } from './sync.ts';
export type { SyncLocks } from './lock.ts';
export type {
  QueueResult,
  RejectedEvent,
  RejectCode,
  Sync,
  SyncFailure,
  SyncOptions,
  SyncState,
  SyncStatus,
} from './sync.ts';
