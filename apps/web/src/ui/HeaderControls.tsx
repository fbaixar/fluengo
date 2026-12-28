import { copy } from '../language/messages/ui.ts';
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
        aria-label={copy().soEfeitosEVibracao}
        title={copy().soEfeitosEVibracao}
        aria-pressed={effects.on}
        onClick={effects.toggle}
      >
        <Icon name={effects.on ? 'voz' : 'mudo'} />
        <span>{copy().efeitos}</span>
      </button>
      <button
        type="button"
        className="theme"
        aria-label={theme === 'dark' ? copy().usarTemaClaro : copy().usarTemaEscuro}
        onClick={toggle}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
      </button>
    </>
  );
}
