import type { LearnerLocale } from '@fluengo/contracts';
import { useId } from 'react';
import flui from '../assets/flui-pensando.webp';
import './language.css';

export interface WrongAudienceProps {
  /** Idioma que a pessoa fala no momento. */
  current: LearnerLocale;
  /** Idioma de quem o curso foi feito (`from` do curso aberto). */
  courseFrom: LearnerLocale;
  /** Trocar o idioma da pessoa para o do curso (o argumento é o `courseFrom`). */
  onSwitchLanguage: (locale: LearnerLocale) => void;
  /** Ver os meus cursos (do público atual). */
  onSeeMyCourses: () => void;
}

const text = {
  'pt-BR': {
    whenPortuguese: {
      title: 'Este curso é para quem fala português',
      body: 'Você abriu um curso de outro público. O progresso de cada curso continua guardado.',
      switch: 'Trocar para português',
    },
    whenSpanish: {
      title: 'Este curso é para quem fala espanhol',
      body: 'Você abriu um curso de outro público. O progresso de cada curso continua guardado.',
      switch: 'Trocar para espanhol',
    },
    seeMine: 'Ver os meus cursos',
  },
  'es-CO': {
    whenPortuguese: {
      title: 'Este curso es para quienes hablan portugués',
      body: 'Abriste un curso de otro público. El progreso de cada curso sigue guardado.',
      switch: 'Cambiar a portugués',
    },
    whenSpanish: {
      title: 'Este curso es para quienes hablan español',
      body: 'Abriste un curso de otro público. El progreso de cada curso sigue guardado.',
      switch: 'Cambiar a español',
    },
    seeMine: 'Ver mis cursos',
  },
} as const;

export function WrongAudience({
  current,
  courseFrom,
  onSwitchLanguage,
  onSeeMyCourses,
}: WrongAudienceProps) {
  const titleId = useId();
  if (current === courseFrom) return null;
  const t = text[current === 'en-US' ? 'pt-BR' : current];
  const copy = courseFrom === 'pt-BR' ? t.whenPortuguese : t.whenSpanish;
  return (
    <section className="lang-wrong" lang={current} aria-labelledby={titleId}>
      <img className="lang-wrong__art" src={flui} alt="" />
      <h1 id={titleId} className="lang-wrong__title">
        {copy.title}
      </h1>
      <p className="lang-wrong__body">{copy.body}</p>
      <div className="lang-wrong__actions">
        <button
          type="button"
          className="btn primary lang-wrong__primary"
          onClick={() => onSwitchLanguage(courseFrom)}
        >
          {copy.switch}
        </button>
        <button type="button" className="btn lang-wrong__secondary" onClick={onSeeMyCourses}>
          {t.seeMine}
        </button>
      </div>
    </section>
  );
}
