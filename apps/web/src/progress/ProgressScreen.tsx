import {
  levelSchema,
  type CourseDetail,
  type CourseId,
  type Level,
  type ProgressResponse,
  type ProgressSummary,
} from '@fluengo/contracts';
import { learningConfig } from '@fluengo/learning';
import { useEffect, useId, useRef, useState } from 'react';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { ProgressIcon, type ProgressIconName } from './icons.tsx';
import './progress.css';

export interface ProgressScreenProps {
  /** Resumo da pessoa: dias de estudo e sementes valem para os dois cursos. */
  summary: ProgressSummary;
  /** Curso mostrado. Trocar esta prop troca os dados do curso, não os da pessoa. */
  course: CourseId;
  /** Níveis e lições publicadas do curso, para mostrar o que já foi feito em cada nível. */
  detail: CourseDetail;
  /** Visitante vê o próprio progresso e um convite discreto para criar conta. */
  guest?: boolean;
  /** Devolva a promessa do envio: o sucesso só aparece depois que ela resolver. */
  onSaveWeeklyGoal?: (course: CourseId, days: number) => void | Promise<unknown>;
  onCreateAccount?: () => void;
}

type GoalStatus = 'idle' | 'saving' | 'saved' | 'error';

interface GoalDraft {
  days: number;
  /** Última meta confirmada pela promessa de salvar ou pela origem. */
  confirmed: number;
  /** Último valor que a origem mandou; só uma mudança dele vale como meta nova. */
  origin: number;
  status: GoalStatus;
}

type Drafts = Partial<Record<CourseId, GoalDraft>>;

const goalDays = [1, 2, 3, 4, 5, 6, 7] as const;

const levelName: Record<Level, string> = { 'pre-a1': 'Pré-A1', a1: 'A1' };

const studyDayLabel = (days: number) => (days === 1 ? 'dia de estudo' : 'dias de estudo');
const lessonLabel = (count: number) => (count === 1 ? 'lição' : 'lições');

function courseLevels(detail: CourseDetail, completed: ReadonlySet<string>) {
  return levelSchema.options
    .filter(
      (level) =>
        detail.course.levels.includes(level) || detail.units.some((unit) => unit.level === level),
    )
    .map((level) => {
      const ids = detail.units
        .filter((unit) => unit.level === level)
        .flatMap((unit) => unit.lessons.map((lesson) => lesson.id));
      return {
        level,
        total: ids.length,
        done: ids.filter((id) => completed.has(id)).length,
      };
    });
}

function Stat({
  kind,
  icon,
  value,
  label,
  note,
  spoken,
}: {
  kind: 'days' | 'xp' | 'seeds';
  icon: ProgressIconName;
  value: number;
  label: string;
  note: string;
  spoken: string;
}) {
  return (
    <div className={`pr-stat pr-stat--${kind}`} role="group" aria-label={spoken}>
      <span className="pr-stat-icon" aria-hidden="true">
        <ProgressIcon name={icon} />
      </span>
      <span className="pr-stat-body" aria-hidden="true">
        <strong className="pr-stat-value">
          <AnimatedNumber value={value} />
        </strong>
        <span className="pr-stat-label">{label}</span>
        <span className="pr-stat-note">{note}</span>
      </span>
    </div>
  );
}

function MissingCourse({ detail }: { detail: CourseDetail }) {
  const titleId = useId();
  return (
    <section className="pr-screen" aria-labelledby={titleId}>
      <header className="pr-head">
        <p className="pr-course">{detail.course.title}</p>
        <h1 id={titleId} className="pr-title" tabIndex={-1}>
          Seu progresso
        </h1>
      </header>
      <p className="pr-note">Ainda não há progresso neste curso.</p>
    </section>
  );
}

interface ViewProps extends ProgressScreenProps {
  progress: ProgressResponse;
}

function ProgressView({
  summary,
  course,
  detail,
  progress,
  guest = false,
  onSaveWeeklyGoal,
  onCreateAccount,
}: ViewProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const goalId = `${baseId}-goal`;
  const levelsId = `${baseId}-levels`;
  const achievementsId = `${baseId}-achievements`;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const alive = useRef(true);
  const pending = useRef<Set<CourseId>>(new Set());
  const [drafts, setDrafts] = useState<Drafts>({});

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // A meta da API é a base; a última confirmada vale até a origem mandar um valor diferente.
  // O ajuste que a pessoa está fazendo nunca é sobrescrito.
  useEffect(() => {
    setDrafts((previous) => {
      const entry = previous[course];
      if (!entry || entry.origin === progress.weeklyGoal) return previous;
      const pendingEdit = entry.days !== entry.confirmed;
      const keepSaved =
        !pendingEdit && entry.status === 'saved' && progress.weeklyGoal === entry.confirmed;
      return {
        ...previous,
        [course]: {
          ...entry,
          origin: progress.weeklyGoal,
          confirmed: progress.weeklyGoal,
          days: pendingEdit ? entry.days : progress.weeklyGoal,
          status: pendingEdit ? entry.status : keepSaved ? 'saved' : 'idle',
        },
      };
    });
  }, [course, progress.weeklyGoal]);

  const draft = drafts[course] ?? {
    days: progress.weeklyGoal,
    confirmed: progress.weeklyGoal,
    origin: progress.weeklyGoal,
    status: 'idle' as const,
  };
  const days = draft.days;
  const goal = draft.confirmed;
  const status = draft.status;
  const saving = status === 'saving';

  const canSave = Boolean(onSaveWeeklyGoal) && !saving && days !== goal;

  const chooseGoal = (next: number) => {
    if (saving) return;
    setDrafts((previous) => {
      const entry = previous[course];
      return {
        ...previous,
        [course]: {
          days: next,
          confirmed: entry?.confirmed ?? progress.weeklyGoal,
          origin: entry?.origin ?? progress.weeklyGoal,
          status: 'idle',
        },
      };
    });
  };

  const saveGoal = () => {
    if (!canSave || !onSaveWeeklyGoal || pending.current.has(course)) return;
    const targetCourse = course;
    const targetDays = days;
    pending.current.add(targetCourse);
    setDrafts((previous) => {
      const entry = previous[targetCourse];
      return {
        ...previous,
        [targetCourse]: {
          days: targetDays,
          confirmed: entry?.confirmed ?? goal,
          origin: entry?.origin ?? progress.weeklyGoal,
          status: 'saving',
        },
      };
    });

    let request: Promise<unknown>;
    try {
      request = Promise.resolve(onSaveWeeklyGoal(targetCourse, targetDays));
    } catch (error) {
      request = Promise.reject(error);
    }
    void request.then(
      () => {
        pending.current.delete(targetCourse);
        if (!alive.current) return;
        setDrafts((previous) => {
          const entry = previous[targetCourse];
          if (!entry) return previous;
          return {
            ...previous,
            [targetCourse]: {
              ...entry,
              confirmed: targetDays,
              status: entry.days === targetDays ? 'saved' : 'idle',
            },
          };
        });
      },
      () => {
        pending.current.delete(targetCourse);
        if (!alive.current) return;
        setDrafts((previous) => {
          const entry = previous[targetCourse];
          if (!entry) return previous;
          return {
            ...previous,
            [targetCourse]: {
              ...entry,
              status:
                entry.status === 'saving' && entry.days === targetDays ? 'error' : entry.status,
            },
          };
        });
      },
    );
  };

  const daysThisWeek = summary.daysThisWeek;
  const goalReached = daysThisWeek >= goal;
  const goalSummary = goalReached
    ? `Meta da semana concluída · ${daysThisWeek} ${studyDayLabel(daysThisWeek)}`
    : `${daysThisWeek} de ${goal} ${goal === 1 ? 'dia' : 'dias'} nesta semana`;

  const completed = new Set(progress.completedLessonIds);
  const levels = courseLevels(detail, completed);
  const allDone =
    levels.length > 0 && levels.every(({ done, total }) => total > 0 && done >= total);
  const achievements = progress.nextAchievements;
  const totalAchievements = learningConfig.achievements.length;

  return (
    <section className="pr-screen" aria-labelledby={titleId}>
      <header className="pr-head">
        <p className="pr-course">{detail.course.title}</p>
        <h1 id={titleId} ref={titleRef} className="pr-title" tabIndex={-1}>
          Seu progresso
        </h1>
      </header>

      {guest && (
        <aside className="pr-guest" aria-label="Conta">
          <p>
            Você está como visitante. Se quiser, crie uma conta para levar seu progresso com você.
          </p>
          {onCreateAccount && (
            <button type="button" className="pr-guest-button" onClick={onCreateAccount}>
              Criar conta
            </button>
          )}
        </aside>
      )}

      <div className="pr-stats">
        <Stat
          kind="days"
          icon="calendar"
          value={summary.studyDays}
          label="Dias de estudo"
          note="Só aumentam. Cada dia conta uma vez."
          spoken={`Dias de estudo: ${summary.studyDays}. Só aumentam. Cada dia conta uma vez.`}
        />
        <Stat
          kind="xp"
          icon="spark"
          value={progress.xp}
          label="XP neste curso"
          note="Não se gasta."
          spoken={`XP neste curso: ${progress.xp}. Não se gasta.`}
        />
        <Stat
          kind="seeds"
          icon="sprout"
          value={summary.seeds}
          label="Sementes"
          note="Para cuidar do Flui."
          spoken={`Sementes: ${summary.seeds}. Para cuidar do Flui.`}
        />
      </div>

      <section className="pr-card pr-goal" aria-labelledby={goalId}>
        <div className="pr-card-head">
          <h2 id={goalId}>Meta semanal</h2>
          <p className="pr-goal-summary">{goalSummary}</p>
        </div>
        <progress
          className="pr-bar"
          max={goal}
          value={Math.min(daysThisWeek, goal)}
          aria-label="Dias de estudo nesta semana"
        />
        <p className="pr-goal-hint">Escolha de 1 a 7 dias. O ritmo é seu.</p>
        <fieldset className="pr-goal-fieldset">
          <legend>Dias de estudo por semana</legend>
          <div className="pr-goal-options">
            {goalDays.map((day) => (
              <button
                key={day}
                type="button"
                className="pr-goal-day"
                aria-pressed={day === days}
                aria-label={`${day} ${day === 1 ? 'dia' : 'dias'} por semana`}
                disabled={saving}
                onClick={() => chooseGoal(day)}
              >
                {day}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="pr-goal-actions">
          <button type="button" className="pr-save" disabled={!canSave} onClick={() => saveGoal()}>
            Salvar meta
          </button>
          {status === 'saving' && (
            <p className="pr-status" role="status">
              Salvando meta…
            </p>
          )}
          {status === 'saved' && (
            <p className="pr-status pr-status--ok" role="status">
              Meta salva.
            </p>
          )}
          {status === 'error' && (
            <p className="pr-status pr-status--error" role="alert">
              Não deu para salvar a meta agora. Tente de novo.
            </p>
          )}
        </div>
      </section>

      <div className="pr-columns">
        <section className="pr-card pr-levels" aria-labelledby={levelsId}>
          <h2 id={levelsId}>Níveis</h2>
          {allDone && (
            <p className="pr-note pr-note--done">Você concluiu todos os níveis deste curso.</p>
          )}
          <ol className="pr-level-list">
            {levels.map(({ level, done, total }) => {
              const label = levelName[level];
              const isDone = total > 0 && done >= total;
              const isCurrent = !isDone && level === progress.level;
              const tag =
                total === 0
                  ? 'Sem lições'
                  : isDone
                    ? '✓ Concluído'
                    : isCurrent
                      ? 'Nível atual'
                      : done > 0
                        ? 'Em andamento'
                        : 'Não iniciado';
              return (
                <li
                  key={level}
                  className={`pr-level${isDone ? ' pr-level--done' : ''}${isCurrent ? ' pr-level--current' : ''}`}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  <div className="pr-level-head">
                    <strong className="pr-level-name">{label}</strong>
                    <span className="pr-level-tag">{tag}</span>
                  </div>
                  <p className="pr-level-count">
                    {done} de {total} {lessonLabel(total)}
                  </p>
                  <progress
                    className="pr-bar"
                    max={total || 1}
                    value={done}
                    aria-label={`${label}: ${done} de ${total} ${lessonLabel(total)} concluídas`}
                  />
                </li>
              );
            })}
          </ol>
        </section>

        <section className="pr-card pr-achievements" aria-labelledby={achievementsId}>
          <h2 id={achievementsId}>Próximas conquistas</h2>
          {achievements.length === 0 ? (
            <p className="pr-note pr-note--done">
              Você já conquistou todas as {totalAchievements} conquistas disponíveis.
            </p>
          ) : (
            <>
              {achievements.length < 3 && (
                <p className="pr-note">
                  {achievements.length === 1
                    ? `Falta só 1 conquista para completar as ${totalAchievements}.`
                    : `Faltam só 2 conquistas para completar as ${totalAchievements}.`}
                </p>
              )}
              <ul className="pr-ach-list">
                {achievements.map((item) => (
                  <li key={item.id} className="pr-ach-item">
                    <span className="pr-ach-medal" aria-hidden="true">
                      <ProgressIcon name="medal" />
                    </span>
                    <div className="pr-ach-body">
                      <div className="pr-ach-head">
                        <strong>{item.title}</strong>
                        <span>
                          {item.current} de {item.target}
                        </span>
                      </div>
                      <progress
                        className="pr-bar"
                        max={item.target}
                        value={item.current}
                        aria-label={`${item.title}: ${item.current} de ${item.target}`}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </section>
  );
}

export function ProgressScreen(props: ProgressScreenProps) {
  const progress = props.summary.courses.find((item) => item.course === props.course);
  if (!progress) return <MissingCourse detail={props.detail} />;
  return <ProgressView {...props} progress={progress} />;
}
