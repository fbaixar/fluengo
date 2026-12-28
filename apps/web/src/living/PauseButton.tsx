import './living.css';
import { copy } from '../language/messages/ui.ts';

interface Props {
  paused: boolean;
  onToggle: () => void;
  /** Só o ícone; o nome acessível continua o mesmo. */
  iconOnly?: boolean;
  className?: string;
}

/** Botão único que pausa todo o movimento da tela (ciclos e gestos). */
export function PauseButton({ paused, onToggle, iconOnly = false, className }: Props) {
  const label = copy().pausarAnimacoes;
  const classes = ['living-pause', iconOnly ? 'living-pause--icon' : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="button"
      className={classes}
      aria-label={label}
      title={label}
      aria-pressed={paused}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {paused ? (
          <path d="M7 5v14l12-7Z" fill="currentColor" />
        ) : (
          <>
            <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
            <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
          </>
        )}
      </svg>
      {!iconOnly && <span className="living-pause__text">{label}</span>}
    </button>
  );
}
