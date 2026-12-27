import type { FluiResponse, ShopCategory } from '@fluengo/contracts';
import { fluiDisplayName, learningConfig, parseFluiName, shopCatalog } from '@fluengo/learning';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import './flui.css';
import { Companion } from './Companion.tsx';
import { nextStage, reactionLabels, stageLabels } from './labels.ts';
import { gesture } from './motion.ts';

export interface NestProps {
  flui: FluiResponse;
  onPat?: () => void;
  onFeed?: (itemId: string) => void;
  onWear?: (category: ShopCategory, itemId: string | null) => void;
  onRename?: (name: string) => void;
  onOpenShop?: () => void;
  onStart?: () => void;
  onExit?: () => void;
  exitLabel?: string;
  accountLabel?: string;
}

const catalogById = new Map(shopCatalog.map((item) => [item.id, item]));

const reactionPose: Record<string, string> = {
  piscadela: 'scaleY(.2)',
  danca: 'rotate(22deg)',
  abraco: 'scale(1.2)',
  cambalhota: 'rotate(360deg)',
};

export function Nest({
  flui,
  onPat,
  onFeed,
  onWear,
  onRename,
  onOpenShop,
  onStart,
  onExit,
  exitLabel = '← Trilha',
  accountLabel,
}: NestProps) {
  const titleId = useId();
  const inputId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const touchRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [savedName, setSavedName] = useState<string | null>(flui.name);
  const [draft, setDraft] = useState(flui.name ?? '');
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    setSavedName(flui.name);
    setDraft(flui.name ?? '');
    setDirty(false);
  }, [flui.name]);

  const displayName = fluiDisplayName(savedName);
  const parsed = parseFluiName(draft);
  const preview = dirty ? (parsed.ok ? fluiDisplayName(parsed.name) : parsed.message) : displayName;
  const stage = flui.stage;
  const heading = stage === 'ovo' ? 'Ovo do Flui' : displayName;
  const following = stage === 'ovo' ? null : nextStage(stage);
  const hint =
    stage === 'ovo'
      ? 'Termine uma lição para o ovo abrir.'
      : following
        ? `${following.label} aos ${following.xp} XP`
        : 'Você chegou à última fase!';

  const foodItems = Object.entries(flui.food).flatMap(([itemId, count]) => {
    if (count <= 0) return [];
    const item = catalogById.get(itemId);
    if (!item || item.category !== 'comida' || !item.price) return [];
    return [{ item, count, gain: learningConfig.affection[item.price] }];
  });
  const ownedItems = shopCatalog.filter(
    (item) => item.category !== 'comida' && flui.owned.includes(item.id),
  );

  function pat() {
    onPat?.();
    setStatus(
      stage === 'ovo' ? 'Toc, toc! Tem alguém aqui.' : `♥ ${displayName} gostou do carinho!`,
    );
    gesture(
      touchRef.current,
      [
        { transform: 'none' },
        { transform: 'translateY(-10px) rotate(12deg)' },
        { transform: 'rotate(-9deg)' },
        { transform: 'none' },
      ],
      480,
    );
  }

  function react(id: string) {
    gesture(
      touchRef.current,
      [
        { transform: 'none' },
        { transform: reactionPose[id] ?? 'scale(1.05)' },
        { transform: 'none' },
      ],
      740,
    );
    setStatus(`♥ ${displayName}`);
  }

  function feed(itemId: string, gain: number) {
    onFeed?.(itemId);
    setStatus(`♥ ${flui.affection + gain} de carinho`);
  }

  function wear(category: ShopCategory, itemId: string | null) {
    onWear?.(category, itemId);
    setStatus(itemId === null ? 'Item retirado.' : 'Item em uso.');
  }

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parseFluiName(draft);
    if (!result.ok) {
      setStatus('');
      inputRef.current?.focus();
      return;
    }
    setSavedName(result.name);
    setDraft(result.name);
    setDirty(false);
    setStatus('Nome salvo.');
    onRename?.(result.name);
  }

  return (
    <section className="flui-nest" aria-labelledby={titleId}>
      {(onExit || accountLabel) && (
        <div className="flui-nest__top">
          {onExit && (
            <button type="button" className="flui-link" onClick={onExit}>
              {exitLabel}
            </button>
          )}
          {accountLabel && <strong>{accountLabel}</strong>}
        </div>
      )}
      <h1 id={titleId} ref={titleRef} tabIndex={-1}>
        {heading}
      </h1>
      <div className="flui-habitat flui-nest__habitat">
        <button
          type="button"
          ref={touchRef}
          className="flui-nest__touch"
          aria-label="Fazer carinho"
          onClick={pat}
        >
          <Companion stage={stage} wearing={flui.wearing} />
        </button>
      </div>
      <p role="status" className="flui-nest__status">
        {status}
      </p>
      <strong className="flui-nest__meta">
        {stageLabels[stage]} · {flui.xp} XP
      </strong>
      <p className="flui-nest__hint">{hint}</p>
      {onOpenShop ? (
        <button type="button" className="flui-btn flui-btn--primary" onClick={onOpenShop}>
          Loja · {flui.seeds} sementes
        </button>
      ) : (
        <p className="flui-nest__seeds">{flui.seeds} sementes</p>
      )}
      <p className="flui-nest__note">
        {flui.affection} de carinho · {learningConfig.seeds.xpPerSeed} XP rendem uma semente
      </p>
      {flui.reactions.length > 0 && (
        <div className="flui-nest__reactions" role="group" aria-label="Reações do Flui">
          {flui.reactions.map((id) => (
            <button
              key={id}
              type="button"
              className="flui-btn flui-btn--small"
              onClick={() => react(id)}
            >
              {reactionLabels[id] ?? id}
            </button>
          ))}
        </div>
      )}
      {stage !== 'ovo' ? (
        <form className="flui-nest__name" onSubmit={saveName}>
          <label htmlFor={inputId}>Escolha o nome do Flui</label>
          <input
            id={inputId}
            ref={inputRef}
            autoComplete="off"
            placeholder="Ex. Carlos"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setDirty(true);
            }}
          />
          <output htmlFor={inputId} aria-live="polite" className="flui-nest__preview">
            {preview}
          </output>
          <button type="submit" className="flui-btn flui-btn--primary">
            Salvar nome
          </button>
        </form>
      ) : (
        onStart && (
          <button type="button" className="flui-btn flui-btn--primary" onClick={onStart}>
            Começar a estudar
          </button>
        )
      )}
      {(foodItems.length > 0 || ownedItems.length > 0) && (
        <div className="flui-nest__care">
          {foodItems.length > 0 && (
            <section className="flui-nest__panel">
              <h2 className="flui-nest__subtitle">Comida</h2>
              <ul className="flui-nest__list">
                {foodItems.map(({ item, count, gain }) => (
                  <li key={item.id} className="flui-nest__item">
                    <span>
                      <strong>{item.name}</strong> <small>{count} na cesta</small>
                    </span>
                    {onFeed && (
                      <button
                        type="button"
                        className="flui-btn flui-btn--small"
                        aria-label={`Oferecer ${item.name} · +${gain} de carinho`}
                        onClick={() => feed(item.id, gain)}
                      >
                        Oferecer · +{gain} de carinho
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {ownedItems.length > 0 && (
            <section className="flui-nest__panel">
              <h2 className="flui-nest__subtitle">Seus itens</h2>
              <ul className="flui-nest__list">
                {ownedItems.map((item) => {
                  const worn = flui.wearing[item.category] === item.id;
                  const label = worn ? 'Retirar' : item.category === 'ninho' ? 'Decorar' : 'Vestir';
                  return (
                    <li key={item.id} className="flui-nest__item">
                      <span>{item.name}</span>
                      {onWear && (
                        <button
                          type="button"
                          className="flui-btn flui-btn--small"
                          aria-label={`${label} ${item.name}`}
                          onClick={() => wear(item.category, worn ? null : item.id)}
                        >
                          {label}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </section>
  );
}
