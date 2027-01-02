import { copy } from '../language/messages/lesson.ts';
import type { Step } from '@fluengo/contracts';
import type { Feedback } from '@fluengo/learning';
import type { ReactNode, MouseEvent } from 'react';
import { audienceHtmlLang, targetHtmlLang, type CourseLike } from '../language/course.ts';
import { Flui } from '../ui/Flui.tsx';
import { Title } from '../ui/Title.tsx';
import { Footer } from './Footer.tsx';

/** A resposta que se esperava, mostrada depois da segunda falha. */
function expected(step: Step, course: CourseLike): ReactNode {
  const target = targetHtmlLang(course);
  const audience = audienceHtmlLang(course);
  const foreign = (value: string) => <span lang={target}>{value}</span>;
  const translated = (value: string) => <span lang={audience}>{value}</span>;
  switch (step.type) {
    case 'choose':
      return foreign(step.options.find((o) => o.id === step.answerId)?.text ?? '');
    case 'listen':
      return (
        <>
          {foreign(step.target)} ={' '}
          {translated(step.options.find((o) => o.id === step.answerId)?.text ?? '')}
        </>
      );
    case 'order':
      return foreign(step.answers[0]!.join(' '));
    case 'type':
      return foreign(step.accepted[0]!);
    case 'match':
      return step.pairs.map((pair) => (
        <span key={pair.target}>
          {foreign(pair.target)} = {translated(pair.pt)}
          <br />
        </span>
      ));
    case 'speak':
      return foreign(step.target);
    default:
      return null;
  }
}

interface Props {
  step: Step;
  course: CourseLike;
  feedback: Feedback;
  kicker: ReactNode;
  guard: (act: () => void) => (event: MouseEvent) => void;
  onNext: () => void;
  /** Botão de avisar um erro deste passo. */
  report?: ReactNode;
}

export function FeedbackScreen({ step, course, feedback, kicker, guard, onNext, report }: Props) {
  if (!('hint' in step)) return null;
  const right = feedback === 'correct' || feedback === 'accent';
  const hint = feedback === 'hint';
  return (
    <>
      <main className={`narrow activity enter ${right ? 'ok' : hint ? 'hint' : 'explain'}`}>
        {kicker}
        <Title focus>
          {right ? copy().acertou : hint ? copy().quaseLaVejaAPista : copy().vamosConferir}
        </Title>
        <div className="speech">
          <Flui pose={right ? 'comemorando' : 'pensando'} />
          <div className="bubble" lang={hint ? audienceHtmlLang(course) : undefined}>
            {hint ? step.hint : expected(step, course)}
          </div>
        </div>
        <div className={`verdict ${right ? 'right' : 'wrong'}`}>
          <strong>
            <svg
              className="answer-mark"
              aria-hidden="true"
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path pathLength="1" d={right ? 'M3 12l6 6L21 5' : 'M5 5l14 14M19 5L5 19'} />
            </svg>
            {right ? copy().respostaCerta : copy().respostaIncorreta}
          </strong>
          {feedback === 'accent' && <span>{copy().atencaoAosAcentos}</span>}
        </div>
        {!hint && <p lang={audienceHtmlLang(course)}>{step.explain}</p>}
        {report && <div className="report-slot">{report}</div>}
      </main>
      <Footer>
        <button type="button" className="btn primary" onClick={guard(onNext)}>
          {hint ? copy().tentarDeNovo : copy().continuar}
        </button>
      </Footer>
    </>
  );
}
