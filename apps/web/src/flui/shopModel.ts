import { uiLocale } from '../language/locale.ts';
import type { LedgerEntry, ShopResponse } from '@fluengo/contracts';
import { buy, fluiState, learningConfig, shopCatalogFor, type Refusal } from '@fluengo/learning';

type Blocked = NonNullable<ShopResponse['items'][number]['blocked']>;

const refusalCodes = {
  conflict: 'EVENT_CONFLICT',
  'unknown-item': 'NOT_FOUND',
  'not-for-sale': 'NOT_FOR_SALE',
  'already-owned': 'ALREADY_OWNED',
  stage: 'STAGE_REQUIRED',
  achievement: 'ACHIEVEMENT_REQUIRED',
  balance: 'INSUFFICIENT_SEEDS',
  'not-owned': 'NOT_OWNED',
  category: 'WRONG_CATEGORY',
  name: 'NAME_REFUSED',
} as const satisfies Record<Refusal, Blocked>;

/**
 * Monta a visão da loja a partir do livro de lançamentos, como o ensaio de compra do servidor:
 * preço, fase, conquista e saldo continuam vindo só de `@fluengo/learning`.
 */
export function shopFromLedger(ledger: readonly LedgerEntry[], occurredAt: string): ShopResponse {
  const { seeds, owned } = fluiState(ledger, undefined, uiLocale());
  return {
    seeds,
    items: shopCatalogFor(uiLocale()).map((item) => {
      const trial = buy(ledger, {
        eventId: `preview-${item.id}`,
        occurredAt,
        itemId: item.id,
      });
      return {
        item,
        cost: item.price ? learningConfig.prices[item.price] : null,
        owned: owned.includes(item.id),
        blocked: trial.ok ? null : refusalCodes[trial.reason],
      };
    }),
  };
}
