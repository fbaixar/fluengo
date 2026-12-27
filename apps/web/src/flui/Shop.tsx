import {
  fluiStageSchema,
  type FluiResponse,
  type ShopCategory,
  type ShopResponse,
} from '@fluengo/contracts';
import { learningConfig, shopCatalog } from '@fluengo/learning';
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
  const [selectedId, setSelectedId] = useState(shop.items[0]?.item.id ?? shopCatalog[0]?.id ?? '');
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
    ? 'Coleção completa!'
    : offlineNow
      ? 'Sem conexão · prévia local'
      : 'Escolha um item para experimentar.';
  const noticeText =
    notice === null
      ? defaultNotice
      : notice.kind === 'bought'
        ? `Compra feita. Saldo de ${shop.seeds} sementes.`
        : notice.kind === 'affection'
          ? `♥ ${flui.affection} de carinho`
          : notice.text;

  function select(itemId: string) {
    setSelectedId(itemId);
    setNotice(null);
  }

  function blockedText(entry: ShopEntry): string {
    const current = entry.item;
    switch (entry.blocked) {
      case 'INSUFFICIENT_SEEDS':
        return `Faltam ${Math.max(0, (entry.cost ?? 0) - shop.seeds)} sementes`;
      case 'STAGE_REQUIRED':
        return `A partir da fase ${stageLabels[current.minStage]}`;
      case 'ACHIEVEMENT_REQUIRED': {
        const title = learningConfig.achievements.find(
          (achievement) => achievement.id === current.achievementId,
        )?.title;
        return title ? `Conquista necessária · ${title}` : 'Conquista necessária';
      }
      default:
        return 'Indisponível agora.';
    }
  }

  function purchase(itemId: string) {
    if (!onBuy) return;
    void run(
      `buy:${itemId}`,
      () => onBuy(itemId),
      () => setNotice({ kind: 'pending', text: 'Comprando…' }),
      () => setNotice({ kind: 'bought' }),
      () =>
        setNotice({
          kind: 'message',
          text: 'Não deu para comprar agora. Tente de novo.',
        }),
    );
  }

  function offer(itemId: string) {
    if (!onFeed) return;
    void run(
      `feed:${itemId}`,
      () => onFeed(itemId),
      () => setNotice({ kind: 'pending', text: 'Um instante…' }),
      () => setNotice({ kind: 'affection' }),
      () =>
        setNotice({
          kind: 'message',
          text: 'Não deu para oferecer agora. Tente de novo.',
        }),
    );
  }

  function useItem(category: ShopCategory, itemId: string | null) {
    if (!onWear) return;
    const key = `wear:${category}:${itemId ?? 'none'}`;
    void run(
      key,
      () => onWear(category, itemId),
      () => setNotice({ kind: 'pending', text: 'Um instante…' }),
      () =>
        setNotice({
          kind: 'message',
          text: itemId === null ? 'Item retirado.' : 'Item em uso.',
        }),
      () =>
        setNotice({
          kind: 'message',
          text: 'Não deu para mudar o item agora. Tente de novo.',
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
      return <strong className="flui-shop__blocked">Comprar indisponível agora.</strong>;
    }
    const pending = isPending(`buy:${current.id}`);
    return (
      <button
        type="button"
        className={label === 'Comprar mais' ? 'flui-btn' : 'flui-btn flui-btn--primary'}
        disabled={pending}
        onClick={() => purchase(current.id)}
      >
        {label} · {entry.cost} sementes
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
            A partir da fase {stageLabels[current.minStage]}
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
              Oferecer · +{gain} de carinho
            </button>
          ) : (
            <strong className="flui-shop__blocked">Oferecer indisponível agora.</strong>
          )}
          {buyButton(entry, 'Comprar mais')}
        </div>
      );
    }

    if (current.category !== 'comida' && isOwned(entry)) {
      if (!stageOk) {
        return (
          <strong className="flui-shop__blocked">
            A partir da fase {stageLabels[current.minStage]}
          </strong>
        );
      }
      const nextItem = worn ? null : current.id;
      const label = worn ? 'Retirar' : current.category === 'ninho' ? 'Decorar' : 'Vestir';
      if (!onWear) {
        return <strong className="flui-shop__blocked">{label} indisponível agora.</strong>;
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
    return buyButton(entry, 'Comprar');
  }

  function shelfLabel(entry: ShopEntry): string {
    const current = entry.item;
    const count = flui.food[current.id] ?? 0;
    if (current.category === 'comida' && count > 0) return `${count} na cesta`;
    if (isOwned(entry)) return '✓ Seu';
    if (current.unlock) return 'Por estudo';
    if (entry.cost !== null) return `${entry.cost} sementes`;
    return '';
  }

  return (
    <section className="flui-shop" aria-labelledby={titleId}>
      <div className="flui-shop__top">
        {onOpenNest && (
          <button type="button" className="flui-link" onClick={onOpenNest}>
            ← Ninho
          </button>
        )}
        <h1 id={titleId} ref={titleRef} tabIndex={-1}>
          Loja
        </h1>
        <strong className="flui-shop__seeds">{shop.seeds} sementes</strong>
      </div>
      <div className="flui-shop__preview">
        <div className="flui-habitat flui-shop__habitat">
          <Companion stage={previewStage} wearing={previewWearing} food={previewFood} />
        </div>
        <div aria-live="polite" className="flui-shop__info">
          <small>Prévia · {stageLabels[previewStage]}</small>
          <h2>{item.name}</h2>
          <p>{item.description}</p>
          {item.unlock && (
            <p>
              {isOwned(selectedEntry) ? 'Você ganhou' : 'Como ganhar'} · {unlockReason(item.unlock)}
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
