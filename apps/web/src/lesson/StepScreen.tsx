import { copy } from '../language/messages/lesson.ts';
// Um passo por tela, escolhido pelo campo `type` do contrato.
import type { Answer, Step } from '@fluengo/contracts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  audienceHtmlLang,
  targetHtmlLang,
  targetLanguageName,
  type CourseLike,
} from '../language/course.ts';
import { Flui } from '../ui/Flui.tsx';
import { speakPair } from '../audio/voice.ts';
import { effectsOn, playEffect } from '../ui/preferences.ts';
import { Title } from '../ui/Title.tsx';
import { Footer } from './Footer.tsx';
import { Listen } from './Listen.tsx';
import { SpeedPicker } from '../audio/SpeedPicker.tsx';
import { listen } from './recognition.ts';

const tipKind = {
  get gramatica() {
    return copy().gramatica;
  },
  get pronuncia() {
    return copy().pronuncia;
  },
  cultura: 'cultura',
  get 'falso-cognato'() {
    return copy().falsoCognato;
  },
};

interface Props {
  step: Step;
  course: CourseLike;
  /** Cabeçalho do curso e da lição acima do título. */
  kicker: ReactNode;
  focus: boolean;
  guard: (act: () => void) => (event: React.MouseEvent) => void;
  /** Sem resposta: passo sem correção. */
  onDone: (answer?: Answer) => void;
  /** Botão de avisar um erro deste passo. */
  report?: ReactNode;
}

function title(step: Step, course: CourseLike): string {
  switch (step.type) {
    case 'teach':
      return copy().novaExpressao;
    case 'tip':
      return step.title;
    case 'dialogue':
      return copy().umaConversaRapida;
    case 'choose':
    case 'listen':
      return step.prompt;
    case 'order':
      return copy().monteAFrase;
    case 'type':
      return copy().escrevaEm(targetLanguageName(course));
    case 'match':
      return copy().ligueOsPares;
    case 'speak':
      return copy().faleEmVozAlta;
  }
}

export function StepScreen({ step, course, kicker, focus, guard, onDone, report }: Props) {
  const [option, setOption] = useState<string>();
  /** Posições das peças já montadas (há peças repetidas). */
  const [built, setBuilt] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<{ side: 'target' | 'pt'; index: number }>();
  const [matched, setMatched] = useState<number[]>([]);
  const [status, setStatus] = useState('');
  const stop = useRef<() => void>(() => {});
  const pendingFocus = useRef<number | null>(null);
  useEffect(() => () => stop.current(), []);

  const info = step.type === 'teach' || step.type === 'tip' || step.type === 'dialogue';
  const targetLang = targetHtmlLang(course);
  const audienceLang = audienceHtmlLang(course);

  function check() {
    switch (step.type) {
      case 'choose':
      case 'listen':
        if (!option) return setStatus(copy().escolhaUmaAlternativa);
        return onDone({ type: step.type, optionId: option });
      case 'order':
        if (!built.length) return setStatus(copy().monteAFrasePrimeiro);
        return onDone({ type: 'order', tokens: built.map((i) => step.tokens[i]!) });
      case 'type':
        if (!typed.trim()) return setStatus(copy().digiteUmaResposta);
        return onDone({ type: 'type', text: typed });
      case 'match':
        if (matched.length < step.pairs.length) return setStatus(copy().ligueTodosOsParesPrimeiro);
        return onDone({ type: 'match', pairs: step.pairs });
    }
  }

  function pick(side: 'target' | 'pt', index: number) {
    if (step.type !== 'match') return;
    const say = () =>
      speakPair(course, side === 'target' ? 'target' : 'translation', step.pairs[index]![side]);
    // No par certo com efeitos ligados, a voz espera o sinal de acerto terminar.
    if (picked && picked.side !== side && picked.index === index && effectsOn())
      setTimeout(say, 180);
    else say();
    if (!picked || picked.side === side) {
      setStatus('');
      return setPicked({ side, index });
    }
    setPicked(undefined);
    if (picked.index === index) {
      playEffect('win');
      const next = [...matched, index];
      setMatched(next);
      const remaining = step.pairs.length - next.length;
      setStatus(remaining > 0 ? copy().parCertoFaltam(remaining) : copy().todosOsParesLigados);
      return;
    }
    const [target, pt] = side === 'target' ? [index, picked.index] : [picked.index, index];
    onDone({
      type: 'match',
      pairs: [
        ...matched.map((i) => step.pairs[i]!),
        { target: step.pairs[target]!.target, pt: step.pairs[pt]!.pt },
      ],
    });
  }

  function speakNow() {
    setStatus(copy().ouvindo);
    stop.current();
    stop.current = listen(
      course,
      (transcript) => onDone({ type: 'speak', transcript }),
      () => setStatus(copy().naoConseguiOuvirTenteDeNovo),
    );
  }

  function body() {
    switch (step.type) {
      case 'teach':
        return (
          <>
            <div className="speech">
              <Flui pose="acenando" />
              <div className="bubble">
                <span lang={targetLang}>{step.target}</span>
                <p lang={audienceLang}>{step.pt}</p>
              </div>
            </div>
            <Listen text={step.target} course={course} />
            {step.note && (
              <p className="note" lang={audienceLang}>
                {step.note}
              </p>
            )}
          </>
        );
      case 'tip':
        return (
          <>
            <div className="speech">
              <Flui pose="pensando" />
              <div className="bubble">
                {copy().dicaDe} {tipKind[step.kind]}
              </div>
            </div>
            <p className="tip" lang={audienceLang}>
              {step.body}
            </p>
          </>
        );
      case 'dialogue':
        return (
          <>
            <p>{copy().toqueEmUmaFalaParaVer}</p>
            <div className="chat">
              {step.lines.map((line, index) => (
                <div className="line" key={index}>
                  <span className="initial" aria-hidden="true">
                    {line.speaker[0]}
                  </span>
                  <div className="message">
                    <strong>{line.speaker}</strong>
                    <details>
                      <summary>
                        <span lang={targetLang}>{line.target}</span>
                      </summary>
                      <p lang={audienceLang}>{line.pt}</p>
                    </details>
                    <Listen
                      text={line.target}
                      speaker={line.speaker}
                      course={course}
                      label={copy().ouvirPessoa(line.speaker)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        );
      case 'choose':
      case 'listen':
        return (
          <>
            {step.type === 'listen' && (
              <div className="speech">
                <Flui pose="lendo" />
                <div className="bubble">
                  <Listen text={step.target} course={course} label={copy().ouvirAFrase} />
                </div>
              </div>
            )}
            {step.type === 'choose' && (
              <div className="speech">
                <Flui pose="pensando" />
                <div className="bubble">{copy().escolhaUmaAlternativa}</div>
              </div>
            )}
            <div className="options" role="group" aria-label={copy().alternativas}>
              {step.options.map((item, index) => (
                <button
                  type="button"
                  className="option"
                  key={item.id}
                  lang={step.type === 'listen' ? audienceLang : targetLang}
                  aria-pressed={option === item.id}
                  onClick={() => {
                    setOption(item.id);
                    setStatus('');
                    playEffect('soft');
                  }}
                >
                  <span className="num" aria-hidden="true">
                    {index + 1}
                  </span>
                  {item.text}
                </button>
              ))}
            </div>
          </>
        );
      case 'order': {
        const chip = (index: number) => (
          <button
            type="button"
            className="btn chip token"
            lang={targetLang}
            key={index}
            ref={(node) => {
              if (node && pendingFocus.current === index) {
                pendingFocus.current = null;
                node.focus();
              }
            }}
            onClick={() => {
              const next = built.includes(index)
                ? built.filter((i) => i !== index)
                : [...built, index];
              pendingFocus.current = index;
              setBuilt(next);
              setStatus(
                next.length
                  ? copy().fraseMontada(
                      next
                        .map((i) => step.tokens[i])
                        .filter((token): token is string => token !== undefined)
                        .join(' '),
                    )
                  : copy().fraseVazia,
              );
            }}
          >
            {step.tokens[index]}
          </button>
        );
        return (
          <>
            <div className="speech">
              <Flui pose="pensando" />
              <div className="bubble" lang={audienceLang}>
                {step.pt}
              </div>
            </div>
            <div className="row bank" role="group" aria-label={copy().suaFrase}>
              {built.map(chip)}
            </div>
            <div className="row" role="group" aria-label={copy().pecasDisponiveis}>
              {step.tokens
                .map((_, i) => i)
                .filter((i) => !built.includes(i))
                .map(chip)}
            </div>
            <p>{copy().toqueEmUmaPalavraParaColocar}</p>
          </>
        );
      }
      case 'type':
        return (
          <>
            <div className="speech">
              <Flui pose="pensando" />
              <div className="bubble" lang={audienceLang}>
                {step.pt}
              </div>
            </div>
            <label>
              {copy().suaResposta}{' '}
              <input
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                maxLength={500}
                lang={targetLang}
                value={typed}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setStatus('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.repeat) {
                    event.preventDefault();
                    check();
                  }
                }}
              />
            </label>
          </>
        );
      case 'match': {
        // A coluna da tradução vem girada uma posição, para os pares não ficarem lado a lado.
        const rotated = step.pairs.map((_, i) => (i + 1) % step.pairs.length);
        const column = (side: 'target' | 'pt', order: number[]) => (
          <div className="column">
            {order.map((index) => {
              const done = matched.includes(index);
              const pairNumber = matched.indexOf(index) + 1;
              const word = step.pairs[index]![side];
              return (
                <button
                  type="button"
                  className="btn"
                  key={index}
                  lang={side === 'target' ? targetLang : audienceLang}
                  disabled={done}
                  aria-label={done ? `${copy().par(pairNumber)} ${word}` : undefined}
                  aria-pressed={picked?.side === side && picked.index === index}
                  onClick={() => pick(side, index)}
                >
                  {done && (
                    <span aria-hidden="true">
                      {'✓\u00a0'}
                      {pairNumber}
                    </span>
                  )}
                  {done && <span className="sr-only"> {copy().parMarcado}</span>}
                  {word}
                </button>
              );
            })}
          </div>
        );
        return (
          <>
            <p>{copy().escolhaUmaExpressaoEDepoisA}</p>
            <div className="pairs">
              {column(
                'target',
                step.pairs.map((_, i) => i),
              )}
              {column('pt', rotated)}
            </div>
          </>
        );
      }
      case 'speak':
        return (
          <>
            <div className="speech">
              <Flui pose="acenando" />
              <div className="bubble">
                <span lang={targetLang}>{step.target}</span>
                <p lang={audienceLang}>{step.pt}</p>
              </div>
            </div>
            <Listen text={step.target} course={course} label={copy().ouvirExemplo} />
            <p>{copy().oReconhecimentoPodeUsarOServico}</p>
          </>
        );
    }
  }

  return (
    <>
      <main className="narrow activity enter" data-type={step.type}>
        {kicker}
        <Title focus={focus}>
          {step.type === 'choose' || step.type === 'listen' || step.type === 'tip' ? (
            <span lang={audienceLang}>{title(step, course)}</span>
          ) : (
            title(step, course)
          )}
        </Title>
        {body()}
        {['teach', 'dialogue', 'listen', 'speak'].includes(step.type) && <SpeedPicker />}
        <p role="status">{status}</p>
        {report && <div className="report-slot">{report}</div>}
      </main>
      <Footer>
        {info ? (
          <button type="button" className="btn primary" onClick={guard(() => onDone())}>
            {copy().continuar}
          </button>
        ) : step.type === 'speak' ? (
          <>
            <button
              type="button"
              className="link"
              onClick={guard(() => onDone({ type: 'speak', skipped: true }))}
            >
              {copy().pularFala}
            </button>
            <button type="button" className="btn primary" onClick={guard(speakNow)}>
              {copy().falarAgora}
            </button>
          </>
        ) : (
          <button type="button" className="btn primary" onClick={guard(check)}>
            {copy().conferir}
          </button>
        )}
      </Footer>
    </>
  );
}
