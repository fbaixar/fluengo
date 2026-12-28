import { uiLocale } from '../language/locale.ts';
import { achievementList } from '@fluengo/learning';
import { copy } from '../language/messages/flui.ts';
import {
  fluiStageSchema,
  type FluiResponse,
  type ShopCategory,
  type ShopResponse,
} from '@fluengo/contracts';
import { learningConfig, shopCatalogFor } from '@fluengo/learning';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './flui.css';
import { Companion } from './Companion.tsx';
import { ItemArt } from './itemArt.tsx';
import { stageIndex, stageLabels, unlockReason } from './labels.ts';
import { usePendingActions } from './usePendingActions.ts';

export interface ShopProps {
  flui: FluiResponse;
  shop: ShopResponse;
  onBuy?: (itemId: string) => void | Promise<unknown>;
  onFeed?: (itemId: string) => void | Promise<unknown>;
  onWear?: (category: ShopCategory, itemId: string | null) => void | Promise<unknown>;
  onOpenNest?: () => void;
  offline?: boolean;
}

type ShopEntry = ShopResponse['items'][number];

type Notice =
  | { kind: 'message'; text: string }
  | { kind: 'pending'; text: string }
  | { kind: 'bought' }
  | { kind: 'affection' };

export function Shop({ flui, shop, onBuy, onFeed, onWear, onOpenNest, offline }: ShopProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [selectedId, setSelectedId] = useState(
    shop.items[0]?.item.id ?? shopCatalogFor(uiLocale())[0]?.id ?? '',
  );
  const [notice, setNotice] = useState<Notice | null>(null);
  const { isPending, run } = usePendingActions();

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  const selectedEntry = shop.items.find((entry) => entry.item.id === selectedId) ?? shop.items[0];
  if (!selectedEntry) return null;
  const item = selectedEntry.item;
  const previewRank = Math.max(stageIndex(flui.stage), stageIndex(item.minStage));
  const previewStage = fluiStageSchema.options[previewRank] ?? flui.stage;
  const previewWearing =
    item.category === 'comida' ? flui.wearing : { ...flui.wearing, [item.category]: item.id };
  const previewFood = item.category === 'comida' ? item.id : null;
  const isOwned = (entry: ShopEntry) =>
    entry.item.category !== 'comida' && (entry.owned || flui.owned.includes(entry.item.id));
  const allCollected = shop.items.every(
    (entry) => entry.item.category === 'comida' || isOwned(entry),
  );
  const offlineNow = offline ?? (typeof navigator !== 'undefined' && navigator.onLine === false);
  const defaultNotice = allCollected
    ? copy().colecaoCompleta
    : offlineNow
      ? copy().semConexaoPreviaLocal
      : copy().escolhaUmItemParaExperimentar;
  const noticeText =
    notice === null
      ? defaultNotice
      : notice.kind === 'bought'
        ? copy().compraFeitaSaldoDeSementes(shop.seeds)
        : notice.kind === 'affection'
          ? copy().deCarinho(flui.affection)
          : notice.text;

  function select(itemId: string) {
    setSelectedId(itemId);
    setNotice(null);
  }

  function blockedText(entry: ShopEntry): string {
    const current = entry.item;
    switch (entry.blocked) {
      case 'INSUFFICIENT_SEEDS':
        return copy().faltamSementes(Math.max(0, (entry.cost ?? 0) - shop.seeds));
      case 'STAGE_REQUIRED':
        return copy().aPartirDaFase(stageLabels[current.minStage]);
      case 'ACHIEVEMENT_REQUIRED': {
        const title = achievementList([], uiLocale()).find(
          (achievement) => achievement.id === current.achievementId,
        )?.title;
        return title ? copy().conquistaNecessaria(title) : copy().requerConquista;
      }
      default:
        return copy().indisponivelAgora;
    }
  }

  function purchase(itemId: string) {
    if (!onBuy) return;
    void run(
      `buy:${itemId}`,
      () => onBuy(itemId),
      () => setNotice({ kind: 'pending', text: copy().comprando }),
      () => setNotice({ kind: 'bought' }),
      () =>
        setNotice({
          kind: 'message',
          text: copy().naoDeuParaComprarAgoraTente,
        }),
    );
  }

  function offer(itemId: string) {
    if (!onFeed) return;
    void run(
      `feed:${itemId}`,
      () => onFeed(itemId),
      () => setNotice({ kind: 'pending', text: copy().umInstante }),
      () => setNotice({ kind: 'affection' }),
      () =>
        setNotice({
          kind: 'message',
          text: copy().naoDeuParaOferecerAgoraTente,
        }),
    );
  }

  function useItem(category: ShopCategory, itemId: string | null) {
    if (!onWear) return;
    const key = `wear:${category}:${itemId ?? 'none'}`;
    void run(
      key,
      () => onWear(category, itemId),
      () => setNotice({ kind: 'pending', text: copy().umInstante }),
      () =>
        setNotice({
          kind: 'message',
          text: itemId === null ? copy().itemRetirado : copy().itemEmUso,
        }),
      () =>
        setNotice({
          kind: 'message',
          text: copy().naoDeuParaMudarOItem,
        }),
    );
  }

  function buyButton(entry: ShopEntry, label: string): ReactNode {
    const current = entry.item;
    if (!current.price || entry.cost === null) return null;
    if (entry.blocked) {
      return <strong className="flui-shop__blocked">{blockedText(entry)}</strong>;
    }
    if (!onBuy) {
      return <strong className="flui-shop__blocked">{copy().comprarIndisponivelAgora}</strong>;
    }
    const pending = isPending(`buy:${current.id}`);
    return (
      <button
        type="button"
        className={label === copy().comprarMais ? 'flui-btn' : 'flui-btn flui-btn--primary'}
        disabled={pending}
        onClick={() => purchase(current.id)}
      >
        {label} · {copy().custo(entry.cost)}
      </button>
    );
  }

  function action(entry: ShopEntry): ReactNode {
    const current = entry.item;
    const stageOk = stageIndex(flui.stage) >= stageIndex(current.minStage);
    const foodCount = flui.food[current.id] ?? 0;
    const worn = flui.wearing[current.category] === current.id;

    if (current.category === 'comida' && foodCount > 0) {
      if (!stageOk) {
        return (
          <strong className="flui-shop__blocked">
            {copy().aPartirDaFase(stageLabels[current.minStage])}
          </strong>
        );
      }
      if (!current.price) return null;
      const gain = learningConfig.affection[current.price];
      return (
        <div className="flui-shop__actions">
          {onFeed ? (
            <button
              type="button"
              className="flui-btn flui-btn--primary"
              disabled={isPending(`feed:${current.id}`)}
              onClick={() => offer(current.id)}
            >
              {copy().oferecer(gain)}
            </button>
          ) : (
            <strong className="flui-shop__blocked">{copy().oferecerIndisponivelAgora}</strong>
          )}
          {buyButton(entry, copy().comprarMais)}
        </div>
      );
    }

    if (current.category !== 'comida' && isOwned(entry)) {
      if (!stageOk) {
        return (
          <strong className="flui-shop__blocked">
            {copy().aPartirDaFase(stageLabels[current.minStage])}
          </strong>
        );
      }
      const nextItem = worn ? null : current.id;
      const label = worn
        ? copy().retirar
        : current.category === 'ninho'
          ? copy().decorar
          : copy().vestir;
      if (!onWear) {
        return (
          <strong className="flui-shop__blocked">
            {label} {copy().acaoIndisponivel}
          </strong>
        );
      }
      return (
        <button
          type="button"
          className="flui-btn flui-btn--primary"
          disabled={isPending(`wear:${current.category}:${nextItem ?? 'none'}`)}
          onClick={() => useItem(current.category, nextItem)}
        >
          {label}
        </button>
      );
    }

    if (!current.price) return null;
    return buyButton(entry, copy().comprar);
  }

  function shelfLabel(entry: ShopEntry): string {
    const current = entry.item;
    const count = flui.food[current.id] ?? 0;
    if (current.category === 'comida' && count > 0) return copy().quantidadeNaCesta(count);
    if (isOwned(entry)) return '✓ Seu';
    if (current.unlock) return copy().porEstudo;
    if (entry.cost !== null) return copy().custo(entry.cost);
    return '';
  }

  return (
    <section className="flui-shop" aria-labelledby={titleId}>
      <div className="flui-shop__top">
        {onOpenNest && (
          <button type="button" className="flui-link" onClick={onOpenNest}>
            {copy().ninho}
          </button>
        )}
        <h1 id={titleId} ref={titleRef} tabIndex={-1}>
          {copy().tituloLoja}
        </h1>
        <strong className="flui-shop__seeds">{copy().custo(shop.seeds)}</strong>
      </div>
      <div className="flui-shop__preview">
        <div className="flui-habitat flui-shop__habitat">
          <Companion stage={previewStage} wearing={previewWearing} food={previewFood} />
        </div>
        <div aria-live="polite" className="flui-shop__info">
          <small>
            {copy().previa} {stageLabels[previewStage]}
          </small>
          <h2>{item.name}</h2>
          <p>{item.description}</p>
          {item.unlock && (
            <p>
              {isOwned(selectedEntry) ? copy().voceGanhou : copy().comoGanhar} ·{' '}
              {unlockReason(item.unlock)}
            </p>
          )}
          {action(selectedEntry)}
        </div>
      </div>
      <p role="status" className="flui-shop__status">
        {noticeText}
      </p>
      <div className="flui-shop__shelf">
        {shop.items.map((entry) => (
          <button
            key={entry.item.id}
            type="button"
            className="flui-shop__goods"
            aria-pressed={selectedEntry.item.id === entry.item.id}
            onClick={() => select(entry.item.id)}
          >
            <ItemArt itemId={entry.item.id} />
            <span>{entry.item.name}</span>
            <small>{shelfLabel(entry)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
