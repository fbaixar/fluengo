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

function italianNotice(language: string) {
  return {
    title: `Questo corso è per chi parla ${language}`,
    body: 'Hai aperto un corso in un’altra lingua. I progressi di ogni corso restano salvati.',
    switch: `Passa a ${language}`,
  };
}
const text = {
  'it-IT': {
    whenPortuguese: italianNotice('portoghese'),
    whenSpanish: italianNotice('spagnolo'),
    whenEnglish: italianNotice('inglese'),
    whenItalian: italianNotice('italiano'),
    seeMine: 'Vedi i miei corsi',
  },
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
    whenEnglish: {
      title: 'Este curso é para quem fala inglês',
      body: 'Você abriu um curso de outro público. O progresso de cada curso continua guardado.',
      switch: 'Trocar para inglês',
    },
    whenItalian: {
      title: 'Este curso é para quem fala italiano',
      body: 'Você abriu um curso de outro público. O progresso de cada curso continua guardado.',
      switch: 'Trocar para italiano',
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
    whenEnglish: {
      title: 'Este curso es para quienes hablan inglés',
      body: 'Abriste un curso de otro público. El progreso de cada curso sigue guardado.',
      switch: 'Cambiar a inglés',
    },
    whenItalian: {
      title: 'Este curso es para quienes hablan italiano',
      body: 'Abriste un curso de otro público. El progreso de cada curso sigue guardado.',
      switch: 'Cambiar a italiano',
    },
    seeMine: 'Ver mis cursos',
  },
  'en-US': {
    whenPortuguese: {
      title: 'This course is for Portuguese speakers',
      body: 'You opened a course made for another audience. Your progress in each course is saved.',
      switch: 'Switch to Portuguese',
    },
    whenSpanish: {
      title: 'This course is for Spanish speakers',
      body: 'You opened a course made for another audience. Your progress in each course is saved.',
      switch: 'Switch to Spanish',
    },
    whenEnglish: {
      title: 'This course is for English speakers',
      body: 'You opened a course made for another audience. Your progress in each course is saved.',
      switch: 'Switch to English',
    },
    whenItalian: {
      title: 'This course is for Italian speakers',
      body: 'You opened a course made for another audience. Your progress in each course is saved.',
      switch: 'Switch to Italian',
    },
    seeMine: 'See my courses',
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
  const t = text[current];
  const copy =
    courseFrom === 'pt-BR'
      ? t.whenPortuguese
      : courseFrom === 'es-CO'
        ? t.whenSpanish
        : courseFrom === 'it-IT'
          ? t.whenItalian
          : t.whenEnglish;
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
