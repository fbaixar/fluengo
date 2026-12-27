// Uma cena: as falas, o áudio e a pergunta. Monta de novo a cada cena (`key`).
import { narrator, type Story, type StoryQuestion } from '@fluengo/contracts';
import { gradeStep, learningConfig } from '@fluengo/learning';
import { useState, type MouseEvent } from 'react';
import { Title } from './Title.tsx';
import { useNarration, type Speak } from './useNarration.ts';

type Scene = Story['scenes'][number];

interface Props {
  story: Story;
  index: number;
  speak: Speak;
  guard: (act: () => void) => (event: MouseEvent) => void;
  onNext: () => void;
}

function VoiceWarning({ story, text }: { story: Story; text: string }) {
  return (
    <p className="st-warning" role="alert">
      Não foi possível iniciar o áudio. Confira o volume de mídia e se há uma voz em{' '}
      {story.course === 'en' ? 'inglês' : 'espanhol'} instalada. Frase:{' '}
      <span lang={story.course}>{text}</span>
    </p>
  );
}

export function SceneView({ story, index, speak, guard, onNext }: Props) {
  const scene: Scene = story.scenes[index]!;
  const question: StoryQuestion | undefined = scene.question;
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const [chosen, setChosen] = useState<string>();
  const [misses, setMisses] = useState(0);
  const [right, setRight] = useState(false);
  const [asked, setAsked] = useState(false);
  const voice = useNarration(speak, story.course);

  const resolved = !question || right || misses >= learningConfig.lesson.attempts;
  const spoken = (line: Scene['lines'][number]) => line.say ?? line.target;
  const toggle = (at: number) => {
    const next = new Set(open);
    if (!next.delete(at)) next.add(at);
    setOpen(next);
  };

  const check = () => {
    if (!question) return;
    if (chosen === undefined) return setAsked(true);
    setAsked(false);
    const grade = gradeStep(question, { type: question.type, optionId: chosen }, story.course);
    if (grade === 'correct') return setRight(true);
    setMisses(misses + 1);
    // Uma segunda tentativa pede uma nova escolha.
    if (misses + 1 < learningConfig.lesson.attempts) setChosen(undefined);
  };

  const answer = question?.options.find((option) => option.id === question.answerId)?.text;

  return (
    <>
      <Title>
        Cena {index + 1} de {story.scenes.length}
      </Title>
      <button
        type="button"
        className="st-button st-small"
        onClick={() =>
          voice.playing === 'scene' ? voice.stop() : voice.play('scene', scene.lines.map(spoken))
        }
      >
        {voice.playing === 'scene' ? 'Parar áudio' : 'Ouvir a cena'}
      </button>
      {voice.failed?.key === 'scene' && <VoiceWarning story={story} text={voice.failed.text} />}

      <ul className="st-lines">
        {scene.lines.map((line, at) => {
          const speakerIndex = story.characters.findIndex((c) => c.id === line.speaker);
          const name =
            line.speaker === narrator
              ? 'Narração'
              : (story.characters[speakerIndex]?.name ?? line.speaker);
          const kind =
            line.speaker === narrator ? 'st-narration' : speakerIndex % 2 ? 'st-right' : 'st-left';
          return (
            <li key={at} className={`st-line ${kind}`}>
              <span className="st-speaker">{name}</span>
              <button
                type="button"
                className="st-phrase"
                aria-expanded={open.has(at)}
                onClick={() => toggle(at)}
              >
                <span lang={story.course}>{line.target}</span>
                <small>{open.has(at) ? 'Ocultar tradução' : 'Ver tradução'}</small>
              </button>
              {open.has(at) && <p className="st-translation">{line.pt}</p>}
              <button
                type="button"
                className="st-link"
                aria-label={`Ouvir fala ${at + 1}, ${name}`}
                onClick={() => voice.play(String(at), [spoken(line)])}
              >
                {voice.playing === String(at) ? 'Ouvindo…' : 'Ouvir'}
              </button>
              {voice.failed?.key === String(at) && (
                <VoiceWarning story={story} text={voice.failed.text} />
              )}
            </li>
          );
        })}
      </ul>

      {story.glossary.length > 0 && (
        <details className="st-glossary">
          <summary>Glossário</summary>
          <dl>
            {story.glossary.map((pair) => (
              <div key={pair.target}>
                <dt lang={story.course}>{pair.target}</dt>
                <dd>{pair.pt}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      {question && (
        <section className="st-question" aria-labelledby="st-prompt">
          <h2 id="st-prompt">{question.prompt}</h2>
          {question.type === 'listen' && (
            <>
              <button
                type="button"
                className="st-button st-small"
                onClick={() => voice.play('question', [question.target])}
              >
                Ouvir a frase
              </button>
              {voice.failed?.key === 'question' && (
                <VoiceWarning story={story} text={voice.failed.text} />
              )}
            </>
          )}
          <div className="st-options" role="group" aria-labelledby="st-prompt">
            {question.options.map((option) => (
              <button
                key={option.id}
                type="button"
                className="st-button st-option"
                aria-pressed={chosen === option.id}
                aria-disabled={resolved}
                onClick={() => !resolved && setChosen(option.id)}
              >
                {option.text}
              </button>
            ))}
          </div>
          <div role="status">
            {asked && <p>Escolha uma resposta para conferir.</p>}
            {!resolved && misses > 0 && !asked && (
              <p className="st-verdict st-wrong">
                <strong>Quase lá! Pista:</strong> {question.hint}
              </p>
            )}
            {resolved && (
              <p className={`st-verdict ${right ? 'st-ok' : 'st-wrong'}`}>
                <strong>{right ? '✓ Resposta certa' : '× Resposta incorreta'}</strong>
                {!right && <span>A resposta é: {answer}.</span>}
                <span>{question.explain}</span>
              </p>
            )}
          </div>
        </section>
      )}

      <div className="st-actions">
        <button
          type="button"
          className="st-button st-primary"
          onClick={guard(resolved ? onNext : check)}
        >
          {!resolved ? 'Conferir' : index + 1 < story.scenes.length ? 'Continuar' : 'Concluir'}
        </button>
      </div>
    </>
  );
}
