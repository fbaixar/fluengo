// Estado do Flui e pedidos da loja, todos derivados do livro de lançamentos.
import type { LearnerLocale, LedgerEntry, ShopCategory, ShopItem } from '@fluengo/contracts';
import { achievementList } from './achievements.ts';
import { compareText } from './compare.ts';
import { learningConfig, type LearningConfig } from './config.ts';
import { fluiDisplayName, parseFluiName } from './name.ts';
import { totals } from './progress.ts';
import { shopCatalog } from './shop.ts';
import { reachedStage, stageRank } from './stage.ts';

export { stageFor } from './stage.ts';

type Entry<K extends LedgerEntry['kind']> = Extract<LedgerEntry, { kind: K }>;

/** O mais recente pelo horário do pedido, mesmo que tenha chegado fora de ordem. */
const byTime = <E extends LedgerEntry>(entries: E[]) =>
  entries.sort(
    (a, b) =>
      Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || compareText(a.eventId, b.eventId),
  );

export function fluiState(
  ledger: readonly LedgerEntry[],
  config: LearningConfig = learningConfig,
  locale: LearnerLocale = 'pt-BR',
) {
  const { xp, seeds } = totals(ledger);
  const owned = new Set<string>();
  const food: Record<string, number> = {};
  const isFood = new Set(shopCatalog.filter((i) => i.category === 'comida').map((i) => i.id));
  let affection = 0;
  let hatched = false;
  for (const entry of ledger) {
    if (entry.kind === 'lesson') hatched = true;
    if ('grants' in entry) entry.grants.forEach((id) => owned.add(id));
    else if (entry.kind === 'buy') {
      if (isFood.has(entry.itemId)) food[entry.itemId] = (food[entry.itemId] ?? 0) + 1;
      else owned.add(entry.itemId);
    } else if (entry.kind === 'feed') {
      affection += entry.affection;
      food[entry.itemId] = (food[entry.itemId] ?? 0) - 1;
    }
  }
  for (const [id, amount] of Object.entries(food)) if (amount <= 0) delete food[id];

  const wearing: Partial<Record<ShopCategory, string>> = {};
  for (const entry of byTime(ledger.filter((e): e is Entry<'wear'> => e.kind === 'wear'))) {
    if (entry.itemId === null) delete wearing[entry.category];
    else wearing[entry.category] = entry.itemId;
  }
  const name = byTime(ledger.filter((e): e is Entry<'name'> => e.kind === 'name')).at(-1)?.name;

  return {
    xp,
    seeds,
    stage: reachedStage(ledger, xp, hatched, config),
    name: name ?? null,
    displayName: fluiDisplayName(name, locale),
    affection,
    reactions: config.reactions.filter((r) => affection >= r.affection).map((r) => r.id as string),
    owned: [...owned],
    food,
    wearing,
  };
}

export type Refusal =
  | 'conflict'
  | 'unknown-item'
  | 'not-for-sale'
  | 'already-owned'
  | 'stage'
  | 'achievement'
  | 'balance'
  | 'not-owned'
  | 'category'
  | 'name';
export type CommandResult =
  { ok: true; ledger: LedgerEntry[]; duplicate: boolean } | { ok: false; reason: Refusal };

interface Request {
  eventId: string;
  occurredAt: string;
}

const refuse = (reason: Refusal): CommandResult => ({ ok: false, reason });

/** Pedido repetido devolve o livro igual; recusado não é gravado e pode ser reenviado. */
function apply(
  ledger: readonly LedgerEntry[],
  request: Request,
  kind: LedgerEntry['kind'],
  make: (base: Request & { day: string }) => LedgerEntry | Refusal,
): CommandResult {
  const existing = ledger.find((entry) => entry.eventId === request.eventId);
  if (existing) {
    return existing.kind === kind
      ? { ok: true, ledger: [...ledger], duplicate: true }
      : refuse('conflict');
  }
  const { eventId, occurredAt } = request;
  // Pedidos da loja não contam como dia de estudo: o dia serve só de registro (UTC).
  const day = new Date(occurredAt).toISOString().slice(0, 10);
  const entry = make({ eventId, occurredAt, day });
  if (typeof entry === 'string') return refuse(entry);
  return { ok: true, ledger: [...ledger, entry], duplicate: false };
}

const tooYoung = (ledger: readonly LedgerEntry[], item: ShopItem) =>
  stageRank(fluiState(ledger).stage) < stageRank(item.minStage);
const find = (itemId: string) => shopCatalog.find((item) => item.id === itemId);

export function buy(
  ledger: readonly LedgerEntry[],
  request: Request & { itemId: string },
): CommandResult {
  return apply(ledger, request, 'buy', (base) => {
    const item = find(request.itemId);
    if (!item) return 'unknown-item';
    if (!item.price) return 'not-for-sale';
    const state = fluiState(ledger);
    if (item.category !== 'comida' && state.owned.includes(item.id)) return 'already-owned';
    if (tooYoung(ledger, item)) return 'stage';
    const required = item.achievementId;
    if (required && !achievementList(ledger).some((a) => a.id === required && a.unlocked)) {
      return 'achievement';
    }
    const cost = learningConfig.prices[item.price];
    if (state.seeds < cost) return 'balance';
    return { ...base, kind: 'buy', itemId: item.id, cost };
  });
}

export function feed(
  ledger: readonly LedgerEntry[],
  request: Request & { itemId: string },
): CommandResult {
  return apply(ledger, request, 'feed', (base) => {
    const item = find(request.itemId);
    if (!item) return 'unknown-item';
    if (item.category !== 'comida' || !item.price) return 'category';
    if (!fluiState(ledger).food[item.id]) return 'not-owned';
    if (tooYoung(ledger, item)) return 'stage';
    const affection = learningConfig.affection[item.price];
    return { ...base, kind: 'feed', itemId: item.id, affection };
  });
}

/** `itemId: null` tira o que estiver vestido na categoria. */
export function wear(
  ledger: readonly LedgerEntry[],
  request: Request & { category: ShopCategory; itemId: string | null },
): CommandResult {
  const { category, itemId } = request;
  return apply(ledger, request, 'wear', (base) => {
    if (itemId !== null) {
      const item = find(itemId);
      if (!item) return 'unknown-item';
      if (item.category !== category || category === 'comida') return 'category';
      if (!fluiState(ledger).owned.includes(item.id)) return 'not-owned';
      if (tooYoung(ledger, item)) return 'stage';
    }
    return { ...base, kind: 'wear', category, itemId };
  });
}

/** Dar ou trocar o nome do filhote, sem custo, depois que o ovo nasce. */
export function rename(
  ledger: readonly LedgerEntry[],
  request: Request & { name: string },
): CommandResult {
  return apply(ledger, request, 'name', (base) => {
    if (fluiState(ledger).stage === 'ovo') return 'stage';
    const parsed = parseFluiName(request.name);
    return parsed.ok ? { ...base, kind: 'name', name: parsed.name } : 'name';
  });
}
