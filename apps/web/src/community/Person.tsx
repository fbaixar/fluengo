// Provisório: o componente de pessoa de outro agente substitui este arquivo na junção.
import type { Person } from '@fluengo/contracts';
import { uiLocale } from '../language/locale.ts';

export function PersonBadge({ person }: { person: Person | null }) {
  if (!person) {
    const label = uiLocale() === 'es-CO' ? 'Persona anónima' : 'Pessoa anônima';
    return (
      <span className="q-person q-person-anon">
        <span className="q-person-initial" aria-hidden="true">
          ?
        </span>
        <span>{label}</span>
      </span>
    );
  }
  const name = person.fluiName ?? person.publicId;
  return (
    <span className="q-person">
      <span className="q-person-initial" aria-hidden="true">
        {person.initial}
      </span>
      <span>{name}</span>
      {person.country && <span className="sr-only">{person.country}</span>}
    </span>
  );
}
