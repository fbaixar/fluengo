import { Icon } from './Icon.tsx';
import { useEffects, useTheme } from './preferences.ts';

export function HeaderControls() {
  const { theme, toggle } = useTheme();
  const effects = useEffects();
  return (
    <>
      <button
        type="button"
        className="effects"
        aria-label="Só efeitos e vibração"
        title="Só efeitos e vibração"
        aria-pressed={effects.on}
        onClick={effects.toggle}
      >
        <Icon name={effects.on ? 'voz' : 'mudo'} />
        <span>Efeitos</span>
      </button>
      <button
        type="button"
        className="theme"
        aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
        onClick={toggle}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
      </button>
    </>
  );
}
