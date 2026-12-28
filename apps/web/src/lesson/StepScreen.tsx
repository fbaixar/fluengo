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
import { playEffect } from '../ui/preferences.ts';
import { Title } from '../ui/Title.tsx';
import { Footer } from './Footer.tsx';
import { Listen } from './Listen.tsx';
import { listen } from './recognition.ts';

const tipKind = {
  gramatica: 'gramática',
  pronuncia: 'pronúncia',
  cultura: 'cultura',
  'falso-cognato': 'falso cognato',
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
}

function title(step: Step, course: CourseLike): string {
  switch (step.type) {
    case 'teach':
      return 'Nova expressão';
    case 'tip':
      return step.title;
    case 'dialogue':
      return 'Uma conversa rápida';
    case 'choose':
    case 'listen':
      return step.prompt;
    case 'order':
      return 'Monte a frase';
    case 'type':
      return `Escreva em ${targetLanguageName(course)}`;
    case 'match':
      return 'Ligue os pares';
    case 'speak':
      return 'Fale em voz alta';
  }
}

export function StepScreen({ step, course, kicker, focus, guard, onDone }: Props) {
  const [option, setOption] = useState<string>();
  /** Posições das peças já montadas (há peças repetidas). */
  const [built, setBuilt] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<{ side: 'target' | 'pt'; index: number }>();
  const [matched, setMatched] = useState<number[]>([]);
  const [status, setStatus] = useState('');
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  const info = step.type === 'teach' || step.type === 'tip' || step.type === 'dialogue';
  const targetLang = targetHtmlLang(course);
  const audienceLang = audienceHtmlLang(course);

  function check() {
    switch (step.type) {
      case 'choose':
      case 'listen':
        if (!option) return setStatus('Escolha uma alternativa.');
        return onDone({ type: step.type, optionId: option });
      case 'order':
        if (!built.length) return setStatus('Monte a frase primeiro.');
        return onDone({ type: 'order', tokens: built.map((i) => step.tokens[i]!) });
      case 'type':
        if (!typed.trim()) return setStatus('Digite uma resposta.');
        return onDone({ type: 'type', text: typed });
      case 'match':
        if (matched.length < step.pairs.length) return setStatus('Ligue todos os pares primeiro.');
        return onDone({ type: 'match', pairs: step.pairs });
    }
  }

  function pick(side: 'target' | 'pt', index: number) {
    if (step.type !== 'match') return;
    if (!picked || picked.side === side) return setPicked({ side, index });
    setPicked(undefined);
    if (picked.index === index) {
      playEffect('win');
      return setMatched([...matched, index]);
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
    setStatus('Ouvindo…');
    stop.current();
    stop.current = listen(
      course,
      (transcript) => onDone({ type: 'speak', transcript }),
      () => setStatus('Não consegui ouvir. Tente de novo ou pule a fala.'),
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
              <div className="bubble">Dica de {tipKind[step.kind]}</div>
            </div>
            <p className="tip" lang={audienceLang}>
              {step.body}
            </p>
          </>
        );
      case 'dialogue':
        return (
          <>
            <p>Toque em uma fala para ver a tradução.</p>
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
                    <Listen text={line.target} course={course} label={`Ouvir ${line.speaker}`} />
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
                  <Listen text={step.target} course={course} label="Ouvir a frase" />
                </div>
              </div>
            )}
            {step.type === 'choose' && (
              <div className="speech">
                <Flui pose="pensando" />
                <div className="bubble">Escolha uma alternativa.</div>
              </div>
            )}
            <div className="options" role="group" aria-label="Alternativas">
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
            onClick={() => {
              setStatus('');
              setBuilt((list) =>
                list.includes(index) ? list.filter((i) => i !== index) : [...list, index],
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
            <div className="row bank" role="group" aria-label="Sua frase">
              {built.map(chip)}
            </div>
            <div className="row" role="group" aria-label="Peças disponíveis">
              {step.tokens
                .map((_, i) => i)
                .filter((i) => !built.includes(i))
                .map(chip)}
            </div>
            <p>Toque em uma palavra para colocar; toque de novo para tirar.</p>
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
              Sua resposta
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
              return (
                <button
                  type="button"
                  className="btn"
                  key={index}
                  lang={side === 'target' ? targetLang : audienceLang}
                  disabled={done}
                  aria-pressed={picked?.side === side && picked.index === index}
                  onClick={() => pick(side, index)}
                >
                  {done && <span aria-hidden="true">✓</span>}
                  {step.pairs[index]![side]}
                </button>
              );
            })}
          </div>
        );
        return (
          <>
            <p>Escolha uma expressão e depois a tradução dela.</p>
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
            <Listen text={step.target} course={course} label="Ouvir exemplo" />
            <p>
              O reconhecimento pode usar o serviço de voz do aparelho ou navegador. Vamos comparar
              as palavras, sem avaliar sotaque. Pode pular sem perder pontos.
            </p>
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
        <p role="status">{status}</p>
      </main>
      <Footer>
        {info ? (
          <button type="button" className="btn primary" onClick={guard(() => onDone())}>
            Continuar
          </button>
        ) : step.type === 'speak' ? (
          <>
            <button
              type="button"
              className="link"
              onClick={guard(() => onDone({ type: 'speak', skipped: true }))}
            >
              Pular fala
            </button>
            <button type="button" className="btn primary" onClick={guard(speakNow)}>
              Falar agora
            </button>
          </>
        ) : (
          <button type="button" className="btn primary" onClick={guard(check)}>
            Conferir
          </button>
        )}
      </Footer>
    </>
  );
}
