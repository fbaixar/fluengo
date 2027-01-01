import { copy } from '../language/messages/game.ts';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  audienceHtmlLang,
  audienceLanguageName,
  targetHtmlLang,
  targetLanguageName,
  type CourseLike,
} from '../language/course.ts';
import { speakPair } from '../audio/voice.ts';
import { buildRounds, randomSeed, ROUND_SIZE, type GamePair, type GameWord } from './rounds.ts';
import './game.css';

/** A linha do par cresce em 260 ms, como no guia de movimento. */
export const LINE_ANIMATION_MS = 260;

type Side = 'target' | 'translation';

interface Selection {
  side: Side;
  pairId: string;
}

interface Line {
  id: string;
  d: string;
}

export interface PairGameProps {
  /** Palavras já estudadas. A mesma tradução nunca cai na mesma rodada. */
  words: readonly GameWord[];
  /** Semente injetável para testes; sem ela, sorteia uma por partida. */
  seed?: number;
  course?: CourseLike;
  /** Título da lição sugerida quando ainda faltam palavras. */
  suggestedLesson?: string;
  onOpenLesson?: () => void;
}

const cardKey = (side: Side, pairId: string) => `${side}:${pairId}`;

export function PairGame({
  words,
  seed,
  course = 'en',
  suggestedLesson,
  onOpenLesson,
}: PairGameProps) {
  const headingId = useId();
  const helpId = useId();
  const leftTitleId = useId();
  const rightTitleId = useId();

  const [replay, setReplay] = useState(0);
  const fallbackSeed = useRef<number | null>(null);
  if (fallbackSeed.current === null) fallbackSeed.current = randomSeed();
  const activeSeed = (seed ?? fallbackSeed.current) + replay;

  const result = useMemo(() => buildRounds(words, activeSeed, course), [words, activeSeed, course]);
  const rounds = result.status === 'ready' ? result.rounds : [];
  const wordsKey = words
    .map((word) => `${word.id}\u0001${word.target}\u0001${word.pt}`)
    .join('\u0002');

  const [roundIndex, setRoundIndex] = useState(0);
  const [matched, setMatched] = useState<readonly string[]>([]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [wrong, setWrong] = useState<readonly string[]>([]);
  const [status, setStatus] = useState('');
  const [lines, setLines] = useState<Line[]>([]);

  const boardRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef(new Map<string, HTMLButtonElement>());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const doneHeadingRef = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef(false);
  const previousSession = useRef(`${activeSeed}\u0003${wordsKey}`);

  const sessionKey = `${activeSeed}\u0003${wordsKey}`;
  useEffect(() => {
    if (previousSession.current === sessionKey) return;
    previousSession.current = sessionKey;
    setRoundIndex(0);
    setMatched([]);
    setSelection(null);
    setWrong([]);
    setStatus('');
    setLines([]);
  }, [sessionKey]);

  const safeIndex = Math.min(roundIndex, Math.max(0, rounds.length - 1));
  const round = rounds[safeIndex];
  const complete = round !== undefined && matched.length === round.pairs.length;

  const targetLang = targetHtmlLang(course);
  const translationLang = audienceHtmlLang(course);
  const languageName = targetLanguageName(course);
  const translationName = audienceLanguageName(course);

  const measureLines = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const box = board.getBoundingClientRect();
    const next: Line[] = [];
    for (const pairId of matched) {
      const left = cardRefs.current.get(cardKey('target', pairId));
      const right = cardRefs.current.get(cardKey('translation', pairId));
      if (!left || !right) continue;
      const a = left.getBoundingClientRect();
      const b = right.getBoundingClientRect();
      const x = a.right - box.left;
      const y = a.top + a.height / 2 - box.top;
      const u = b.left - box.left;
      const v = b.top + b.height / 2 - box.top;
      next.push({ id: pairId, d: `M${x} ${y} C${u} ${y} ${x} ${v} ${u} ${v}` });
    }
    setLines(next);
  }, [matched]);

  useEffect(() => {
    measureLines();
    const board = boardRef.current;
    if (!board) return;
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measureLines());
    observer?.observe(board);
    window.addEventListener('resize', measureLines);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measureLines);
    };
  }, [measureLines]);

  const firstSession = useRef(true);
  useEffect(() => {
    if (firstSession.current) {
      firstSession.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [roundIndex, activeSeed]);

  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    if (complete) return;
    const next = boardRef.current?.querySelector<HTMLButtonElement>('.fg-card:not(:disabled)');
    next?.focus();
  }, [matched, complete]);

  useEffect(() => {
    if (complete) doneHeadingRef.current?.focus();
  }, [complete]);

  const activate = (side: Side, pairId: string) => {
    if (!round || matched.includes(pairId)) return;
    const card = round.pairs.find((candidate) => candidate.id === pairId);
    if (card) speakPair(course, side, side === 'target' ? card.target : card.pt);
    const key = cardKey(side, pairId);
    if (!selection) {
      setWrong([]);
      setSelection({ side, pairId });
      setStatus('');
      return;
    }
    if (selection.side === side) {
      setWrong([]);
      setSelection(selection.pairId === pairId ? null : { side, pairId });
      setStatus('');
      return;
    }
    if (selection.pairId === pairId) {
      const pair = round.pairs.find((candidate) => candidate.id === pairId);
      if (!pair) return;
      setWrong([]);
      setMatched((current) => (current.includes(pairId) ? current : [...current, pairId]));
      setSelection(null);
      setStatus(copy().parCertoE(pair.target, pair.pt));
      pendingFocus.current = true;
      return;
    }
    setWrong([cardKey(selection.side, selection.pairId), key]);
    setSelection(null);
    setStatus(copy().aindaNaoTenteDeNovo);
  };

  const handleKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    side: Side,
    pairId: string,
  ) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (event.repeat) return;
    activate(side, pairId);
  };

  const handleNext = () => {
    setMatched([]);
    setSelection(null);
    setWrong([]);
    setStatus('');
    setLines([]);
    if (safeIndex + 1 < rounds.length) {
      setRoundIndex(safeIndex + 1);
    } else {
      setRoundIndex(0);
      setReplay((value) => value + 1);
    }
  };

  if (result.status === 'too-few') {
    return (
      <section className="fg-game" aria-labelledby={headingId}>
        <div className="fg-head">
          <h2 id={headingId} ref={headingRef} tabIndex={-1} className="fg-title">
            {copy().aindaFaltamPalavras}
          </h2>
          <p className="fg-note">{copy().rodadaMinima(ROUND_SIZE)}</p>
        </div>
        <div className="fg-empty">
          <p>{copy().faltam(result.have, result.need)}</p>
          <p>{copy().facaUmaLicaoParaAprenderMais}</p>
          {suggestedLesson !== undefined && (
            <p className="fg-suggestion">
              {copy().sugestaoDeLicao} {suggestedLesson}
            </p>
          )}
          {onOpenLesson && (
            <button type="button" className="fg-primary" onClick={onOpenLesson}>
              {copy().irParaALicao}
            </button>
          )}
        </div>
      </section>
    );
  }

  if (!round) return null;

  const pairById = new Map(round.pairs.map((pair) => [pair.id, pair]));
  const lastRound = safeIndex + 1 >= rounds.length;

  const renderCard = (side: Side, pair: GamePair) => {
    const key = cardKey(side, pair.id);
    const isMatched = matched.includes(pair.id);
    const pairNumber = matched.indexOf(pair.id) + 1;
    const word = side === 'target' ? pair.target : pair.pt;
    const isSelected = selection?.side === side && selection.pairId === pair.id;
    const isWrong = wrong.includes(key);
    const state = isMatched ? 'matched' : isWrong ? 'wrong' : isSelected ? 'selected' : 'idle';
    return (
      <button
        key={key}
        ref={(element) => {
          if (element) cardRefs.current.set(key, element);
          else cardRefs.current.delete(key);
        }}
        type="button"
        className="fg-card"
        lang={side === 'target' ? targetLang : translationLang}
        aria-label={isMatched ? `${copy().par(pairNumber)} ${word}` : undefined}
        aria-pressed={isMatched || isSelected}
        data-state={state}
        disabled={isMatched}
        onClick={() => activate(side, pair.id)}
        onKeyDown={(event) => handleKeyDown(event, side, pair.id)}
      >
        {isMatched && (
          <span className="fg-mark" aria-hidden="true">
            {'✓\u00a0'}
            {pairNumber}
          </span>
        )}
        {isWrong && (
          <span className="fg-mark" aria-hidden="true">
            ×
          </span>
        )}
        <span>{word}</span>
      </button>
    );
  };

  return (
    <section className="fg-game" aria-labelledby={headingId}>
      <div className="fg-head">
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className="fg-title">
          {copy().ligueAsPalavras}
        </h2>
        <p className="fg-meta">
          <span>
            {copy().rodada} {safeIndex + 1} {copy().de} {rounds.length}
          </span>
          <span>{copy().praticaLivre}</span>
        </p>
        <progress
          className="fg-progress"
          max={round.pairs.length}
          value={matched.length}
          aria-label={copy().paresDaRodada}
        />
        <p className="fg-note" id={helpId}>
          {copy().toqueOuUseOTecladoEscolha}
        </p>
      </div>

      <div className="fg-board" ref={boardRef} aria-describedby={helpId}>
        <svg className="fg-lines" aria-hidden="true">
          {lines.map((line) => (
            <path
              key={line.id}
              className="fg-line"
              data-pair={line.id}
              d={line.d}
              pathLength={1}
              style={{ animationDuration: `${LINE_ANIMATION_MS}ms` }}
            />
          ))}
        </svg>
        <div className="fg-column" role="group" aria-labelledby={leftTitleId}>
          <h3 className="fg-column-title" id={leftTitleId}>
            {copy().em} {languageName}
          </h3>
          {round.left.map((pairId) => {
            const pair = pairById.get(pairId);
            return pair ? renderCard('target', pair) : null;
          })}
        </div>
        <div className="fg-column" role="group" aria-labelledby={rightTitleId}>
          <h3 className="fg-column-title" id={rightTitleId}>
            {copy().em} {translationName}
          </h3>
          {round.right.map((pairId) => {
            const pair = pairById.get(pairId);
            return pair ? renderCard('translation', pair) : null;
          })}
        </div>
      </div>

      <p className="fg-status" role="status">
        {status}
      </p>

      {complete && (
        <div className="fg-done">
          <h3 ref={doneHeadingRef} tabIndex={-1} className="fg-done-title">
            {lastRound ? copy().voceCompletouOJogo : copy().rodadaCompleta}
          </h3>
          <p className="fg-note">
            {lastRound ? copy().queTalJogarDeNovoPara : copy().muitoBemVamosParaAProxima}
          </p>
          <button type="button" className="fg-primary" onClick={handleNext}>
            {lastRound ? copy().jogarDeNovo : copy().proximaRodada}
          </button>
        </div>
      )}
    </section>
  );
}
