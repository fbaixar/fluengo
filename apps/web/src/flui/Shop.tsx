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

export function Shop({ flui, shop, onBuy, onFeed, onWear, onOpenNest, offline }: ShopProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const pendingRef = useRef<string | null>(null);
  const [selectedId, setSelectedId] = useState(shop.items[0]?.item.id ?? shopCatalog[0]?.id ?? '');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const foodKey = JSON.stringify(flui.food);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  // A resposta nova da compra (saldo, posse ou cesta) libera outra compra.
  useEffect(() => {
    pendingRef.current = null;
    setPendingId(null);
  }, [shop.seeds, flui.seeds, flui.owned.length, foodKey]);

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

  function purchase(itemId: string, cost: number) {
    if (pendingRef.current === itemId) return;
    pendingRef.current = itemId;
    setPendingId(itemId);
    setNotice(`Compra feita. Saldo de ${Math.max(0, shop.seeds - cost)} sementes.`);
    const result = onBuy?.(itemId);
    if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
      Promise.resolve(result).catch(() => {
        pendingRef.current = null;
        setPendingId(null);
        setNotice('Não deu para comprar agora. Tente de novo.');
      });
    }
  }

  function offer(itemId: string, gain: number) {
    onFeed?.(itemId);
    setNotice(`♥ ${flui.affection + gain} de carinho`);
  }

  function useItem(category: ShopCategory, itemId: string | null) {
    onWear?.(category, itemId);
    setNotice(itemId === null ? 'Item retirado.' : 'Item em uso.');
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
        <button
          type="button"
          className="flui-btn flui-btn--primary"
          onClick={() => offer(current.id, gain)}
        >
          Oferecer · +{gain} de carinho
        </button>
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
      const label = worn ? 'Retirar' : current.category === 'ninho' ? 'Decorar' : 'Vestir';
      return (
        <button
          type="button"
          className="flui-btn flui-btn--primary"
          onClick={() => useItem(current.category, worn ? null : current.id)}
        >
          {label}
        </button>
      );
    }

    if (!current.price) return null;
    if (entry.blocked) {
      return <strong className="flui-shop__blocked">{blockedText(entry)}</strong>;
    }
    if (entry.cost === null) return null;
    const pending = pendingId === current.id;
    return (
      <button
        type="button"
        className="flui-btn flui-btn--primary"
        disabled={!onBuy || pending}
        onClick={() => purchase(current.id, entry.cost ?? 0)}
      >
        Comprar · {entry.cost} sementes
      </button>
    );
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
        {notice ?? defaultNotice}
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
