import { uiLocale } from '../language/locale.ts';
import { copy } from '../language/messages/flui.ts';
import type { FluiResponse, ShopCategory } from '@fluengo/contracts';
import { fluiDisplayName, learningConfig, parseFluiName, shopCatalogFor } from '@fluengo/learning';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import './flui.css';
import { Companion } from './Companion.tsx';
import { nextStage, reactionLabels, stageLabels } from './labels.ts';
import { gesture } from './motion.ts';
import { usePendingActions, type AsyncAction } from './usePendingActions.ts';

export interface NestProps {
  flui: FluiResponse;
  onPat?: () => AsyncAction;
  onFeed?: (itemId: string) => AsyncAction;
  onWear?: (category: ShopCategory, itemId: string | null) => AsyncAction;
  onRename?: (name: string) => AsyncAction;
  onOpenShop?: () => AsyncAction;
  onStart?: () => AsyncAction;
  onExit?: () => AsyncAction;
  exitLabel?: string;
  accountLabel?: string;
}

type Notice =
  | { kind: 'message'; text: string }
  | { kind: 'pending'; text: string }
  | { kind: 'affection' }
  | { kind: 'pat' }
  | { kind: 'wear'; removed: boolean }
  | { kind: 'saved' };

const catalogItem = (id: string) => shopCatalogFor(uiLocale()).find((item) => item.id === id);

const reactionPose: Record<string, string> = {
  piscadela: 'scaleY(.2)',
  danca: 'rotate(22deg)',
  abraco: 'scale(1.2)',
  cambalhota: 'rotate(360deg)',
};

const nameRefused = () => copy().queTalOutroNomeParaO;
const nameRetry = () => copy().naoDeuParaSalvarONome;

function renameErrorMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim().toUpperCase() === 'NAME_REFUSED') {
    return nameRefused();
  }
  if (error && typeof error === 'object') {
    const maybe = error as {
      code?: unknown;
      message?: unknown;
      error?: { code?: unknown; message?: unknown };
    };
    const body = maybe.error && typeof maybe.error === 'object' ? maybe.error : maybe;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const refused =
      body.code === 'NAME_REFUSED' ||
      message.toUpperCase() === 'NAME_REFUSED' ||
      (/nome|nombre/i.test(message) && /outro|escolh|otro|elige/i.test(message));
    if (refused) {
      return /nome|nombre|letras/i.test(message) && !/^name_refused$/i.test(message)
        ? message
        : nameRefused();
    }
  }
  return nameRetry();
}

export function Nest({
  flui,
  onPat,
  onFeed,
  onWear,
  onRename,
  onOpenShop,
  onStart,
  onExit,
  exitLabel = copy().voltarTrilha,
  accountLabel,
}: NestProps) {
  const titleId = useId();
  const inputId = useId();
  const nameReasonId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const touchRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [savedName, setSavedName] = useState<string | null>(flui.name);
  const [draft, setDraft] = useState(flui.name ?? '');
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const { isPending, run } = usePendingActions();

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    setSavedName(flui.name);
    // O rascunho digitado só é sincronizado quando a pessoa ainda não mexeu no campo.
    if (!dirty) setDraft(flui.name ?? '');
  }, [flui.name]);

  const displayName = fluiDisplayName(savedName, uiLocale());
  const parsed = parseFluiName(draft, uiLocale());
  const preview = dirty
    ? parsed.ok
      ? fluiDisplayName(parsed.name, uiLocale())
      : parsed.message
    : displayName;
  const stage = flui.stage;
  const heading = stage === 'ovo' ? copy().ovoDoFlui : displayName;
  const following = stage === 'ovo' ? null : nextStage(stage);
  const hint =
    stage === 'ovo'
      ? copy().termineUmaLicaoParaOOvo
      : following
        ? copy().proximaFase(following.label, following.xp)
        : copy().voceChegouAUltimaFase;
  const status =
    notice === null
      ? ''
      : notice.kind === 'affection'
        ? copy().deCarinho(flui.affection)
        : notice.kind === 'pat'
          ? stage === 'ovo'
            ? copy().tocTocTemAlguemAqui
            : copy().gostouDoCarinho(displayName)
          : notice.kind === 'wear'
            ? notice.removed
              ? copy().itemRetirado
              : copy().itemEmUso
            : notice.kind === 'saved'
              ? copy().nomeSalvo
              : notice.text;

  const foodItems = Object.entries(flui.food).flatMap(([itemId, count]) => {
    if (count <= 0) return [];
    const item = catalogItem(itemId);
    if (!item || item.category !== 'comida' || !item.price) return [];
    return [{ item, count, gain: learningConfig.affection[item.price] }];
  });
  const ownedItems = shopCatalogFor(uiLocale()).filter(
    (item) => item.category !== 'comida' && flui.owned.includes(item.id),
  );

  function pat() {
    if (!onPat) return;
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
    void run(
      'pat',
      () => onPat(),
      () => setNotice({ kind: 'pending', text: copy().umInstante }),
      () => setNotice({ kind: 'pat' }),
      () =>
        setNotice({
          kind: 'message',
          text: copy().naoDeuParaFazerCarinhoAgora,
        }),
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
    setNotice({ kind: 'message', text: `♥ ${displayName}` });
  }

  function feed(itemId: string) {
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

  function wear(category: ShopCategory, itemId: string | null) {
    if (!onWear) return;
    const key = `wear:${category}:${itemId ?? 'none'}`;
    void run(
      key,
      () => onWear(category, itemId),
      () => setNotice({ kind: 'pending', text: copy().umInstante }),
      () => setNotice({ kind: 'wear', removed: itemId === null }),
      () =>
        setNotice({
          kind: 'message',
          text: copy().naoDeuParaMudarOItem,
        }),
    );
  }

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onRename) return;
    const result = parseFluiName(draft, uiLocale());
    if (!result.ok) {
      setNotice(null);
      inputRef.current?.focus();
      return;
    }
    const name = result.name;
    void run(
      'rename',
      () => onRename(name),
      () => setNotice({ kind: 'pending', text: copy().salvando }),
      () => {
        setSavedName(name);
        setDraft(name);
        setDirty(false);
        setNotice({ kind: 'saved' });
      },
      (error) => {
        setDirty(true);
        setNotice({ kind: 'message', text: renameErrorMessage(error) });
      },
    );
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
        {onPat ? (
          <button
            type="button"
            ref={touchRef}
            className="flui-nest__touch"
            aria-label={copy().fazerCarinho}
            disabled={isPending('pat')}
            onClick={pat}
          >
            <Companion stage={stage} wearing={flui.wearing} />
          </button>
        ) : (
          <div className="flui-nest__touch flui-nest__touch--static">
            <Companion stage={stage} wearing={flui.wearing} />
          </div>
        )}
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
          {copy().loja} {copy().custo(flui.seeds)}
        </button>
      ) : (
        <p className="flui-nest__seeds">{copy().custo(flui.seeds)}</p>
      )}
      <p className="flui-nest__note">
        {copy().saldo(flui.affection, learningConfig.seeds.xpPerSeed)}
      </p>
      {flui.reactions.length > 0 && (
        <div className="flui-nest__reactions" role="group" aria-label={copy().reacoesDoFlui}>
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
        <form
          className="flui-nest__name"
          onSubmit={saveName}
          aria-describedby={onRename ? undefined : nameReasonId}
        >
          <label htmlFor={inputId}>{copy().escolhaONomeDoFlui}</label>
          <input
            id={inputId}
            ref={inputRef}
            autoComplete="off"
            placeholder={copy().exCarlos}
            value={draft}
            disabled={!onRename || isPending('rename')}
            onChange={(event) => {
              setDraft(event.target.value);
              setDirty(true);
            }}
          />
          <output htmlFor={inputId} aria-live="polite" className="flui-nest__preview">
            {preview}
          </output>
          {!onRename && (
            <p id={nameReasonId} className="flui-nest__unavailable">
              {copy().salvarONomeNaoEstaDisponivel}
            </p>
          )}
          <button
            type="submit"
            className="flui-btn flui-btn--primary"
            disabled={!onRename || isPending('rename')}
          >
            {copy().salvarNome}
          </button>
        </form>
      ) : (
        onStart && (
          <button type="button" className="flui-btn flui-btn--primary" onClick={onStart}>
            {copy().comecarAEstudar}
          </button>
        )
      )}
      {(foodItems.length > 0 || ownedItems.length > 0) && (
        <div className="flui-nest__care">
          {foodItems.length > 0 && (
            <section className="flui-nest__panel">
              <h2 className="flui-nest__subtitle">{copy().comida}</h2>
              <ul className="flui-nest__list">
                {foodItems.map(({ item, count, gain }) => (
                  <li key={item.id} className="flui-nest__item">
                    <span>
                      <strong>{item.name}</strong> <small>{copy().quantidadeNaCesta(count)}</small>
                    </span>
                    {onFeed && (
                      <button
                        type="button"
                        className="flui-btn flui-btn--small"
                        aria-label={copy().oferecerDeCarinho(item.name, gain)}
                        disabled={isPending(`feed:${item.id}`)}
                        onClick={() => feed(item.id)}
                      >
                        {copy().oferecer(gain)}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {ownedItems.length > 0 && (
            <section className="flui-nest__panel">
              <h2 className="flui-nest__subtitle">{copy().seusItens}</h2>
              <ul className="flui-nest__list">
                {ownedItems.map((item) => {
                  const worn = flui.wearing[item.category] === item.id;
                  const nextItem = worn ? null : item.id;
                  const label = worn
                    ? copy().retirar
                    : item.category === 'ninho'
                      ? copy().decorar
                      : copy().vestir;
                  return (
                    <li key={item.id} className="flui-nest__item">
                      <span>{item.name}</span>
                      {onWear && (
                        <button
                          type="button"
                          className="flui-btn flui-btn--small"
                          aria-label={`${label} ${item.name}`}
                          disabled={isPending(`wear:${item.category}:${nextItem ?? 'none'}`)}
                          onClick={() => wear(item.category, nextItem)}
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
