import { copy } from '../language/messages/stories.ts';
// Uma cena: as falas, o áudio e a pergunta. Monta de novo a cada cena (`key`).
import { narrator, type Story, type StoryQuestion } from '@fluengo/contracts';
import { gradeStep, learningConfig } from '@fluengo/learning';
import { useState, type MouseEvent } from 'react';
import {
  audienceHtmlLang,
  targetHtmlLang,
  targetLanguageName,
  type CourseLike,
} from '../language/course.ts';
import { Title } from './Title.tsx';
import { useNarration, type Speak } from './useNarration.ts';

type Scene = Story['scenes'][number];

interface Props {
  story: Story;
  courseInfo?: CourseLike;
  index: number;
  speak: Speak;
  guard: (act: () => void) => (event: MouseEvent) => void;
  onNext: () => void;
}

function VoiceWarning({ course, text }: { course: CourseLike; text: string }) {
  return (
    <p className="st-warning" role="alert">
      {copy().audioIndisponivel(targetLanguageName(course))}{' '}
      <span lang={targetHtmlLang(course)}>{text}</span>
    </p>
  );
}

export function SceneView({ story, courseInfo, index, speak, guard, onNext }: Props) {
  const course = courseInfo ?? story.course;
  const targetLang = targetHtmlLang(course);
  const audienceLang = audienceHtmlLang(course);
  const scene: Scene = story.scenes[index]!;
  const question: StoryQuestion | undefined = scene.question;
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const [chosen, setChosen] = useState<string>();
  const [misses, setMisses] = useState(0);
  const [right, setRight] = useState(false);
  const [asked, setAsked] = useState(false);
  const voice = useNarration(speak, course);

  const resolved = !question || right || misses >= learningConfig.lesson.attempts;
  const spoken = (line: Scene['lines'][number]) => ({
    text: line.say ?? line.target,
    speaker: line.speaker,
  });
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
        {copy().cena} {index + 1} {copy().de} {story.scenes.length}
      </Title>
      <button
        type="button"
        className="st-button st-small"
        onClick={() =>
          voice.playing === 'scene' ? voice.stop() : voice.play('scene', scene.lines.map(spoken))
        }
      >
        {voice.playing === 'scene' ? copy().pararAudio : copy().ouvirACena}
      </button>
      {voice.failed?.key === 'scene' && <VoiceWarning course={course} text={voice.failed.text} />}

      <ul className="st-lines">
        {scene.lines.map((line, at) => {
          const speakerIndex = story.characters.findIndex((c) => c.id === line.speaker);
          const name =
            line.speaker === narrator
              ? copy().narracao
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
                <span lang={targetLang}>{line.target}</span>
                <small>{open.has(at) ? copy().ocultarTraducao : copy().verTraducao}</small>
              </button>
              {open.has(at) && (
                <p className="st-translation" lang={audienceLang}>
                  {line.pt}
                </p>
              )}
              <button
                type="button"
                className="st-link"
                aria-label={copy().ouvirFala(at + 1, name)}
                onClick={() => voice.play(String(at), [spoken(line)])}
              >
                {voice.playing === String(at) ? copy().ouvindo : copy().ouvir}
              </button>
              {voice.failed?.key === String(at) && (
                <VoiceWarning course={course} text={voice.failed.text} />
              )}
            </li>
          );
        })}
      </ul>

      {story.glossary.length > 0 && (
        <details className="st-glossary">
          <summary>{copy().glossario}</summary>
          <dl>
            {story.glossary.map((pair) => (
              <div key={pair.target}>
                <dt lang={targetLang}>{pair.target}</dt>
                <dd lang={audienceLang}>{pair.pt}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      {question && (
        <section className="st-question" aria-labelledby="st-prompt">
          <h2 id="st-prompt" lang={audienceLang}>
            {question.prompt}
          </h2>
          {question.type === 'listen' && (
            <>
              <button
                type="button"
                className="st-button st-small"
                onClick={() => {
                  // A pergunta repete uma fala da cena: toca com a voz de quem falou.
                  const line = scene.lines.find((item) => item.target === question.target);
                  voice.play('question', [
                    line ? spoken(line) : { text: question.target, speaker: '' },
                  ]);
                }}
              >
                {copy().ouvirAFrase}
              </button>
              {voice.failed?.key === 'question' && (
                <VoiceWarning course={course} text={voice.failed.text} />
              )}
            </>
          )}
          <div className="st-options" role="group" aria-labelledby="st-prompt">
            {question.options.map((option) => (
              <button
                key={option.id}
                type="button"
                className="st-button st-option"
                lang={audienceLang}
                aria-pressed={chosen === option.id}
                aria-disabled={resolved}
                onClick={() => !resolved && setChosen(option.id)}
              >
                {option.text}
              </button>
            ))}
          </div>
          <div role="status">
            {asked && <p>{copy().escolhaUmaRespostaParaConferir}</p>}
            {!resolved && misses > 0 && !asked && (
              <p className="st-verdict st-wrong" lang={audienceLang}>
                <strong>{copy().quaseLaPista}</strong> {question.hint}
              </p>
            )}
            {resolved && (
              <p className={`st-verdict ${right ? 'st-ok' : 'st-wrong'}`} lang={audienceLang}>
                <strong>{right ? copy().respostaCerta : copy().respostaIncorreta}</strong>
                {!right && (
                  <span>
                    {copy().aRespostaE} {answer}.
                  </span>
                )}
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
          {!resolved
            ? copy().conferir
            : index + 1 < story.scenes.length
              ? copy().continuar
              : copy().concluir}
        </button>
      </div>
    </>
  );
}
