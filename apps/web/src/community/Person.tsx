// Identidade pública de quem participa da comunidade. Nunca mostra e-mail, nome real nem id interno.
import type { Person } from '@fluengo/contracts';
import { uiLocale } from '../language/locale.ts';
import { copy } from '../language/messages/community.ts';
import { BadgeIcon } from './badges.tsx';
import { countryName } from './countries.ts';
import './community.css';

export function CountryFlag({ country }: { country: string }) {
  const name = countryName(country, uiLocale());
  return (
    <img
      className="country-flag"
      src={`/flags/${country}.svg`}
      alt={name}
      width={27}
      height={18}
      loading="lazy"
      decoding="async"
    />
  );
}

export function PersonBadge({ person }: { person: Person | null }) {
  const c = copy();
  if (!person) {
    return (
      <span className="person-badge person-badge--gone">
        <span className="person-initial" aria-hidden="true">
          ?
        </span>
        <span className="person-name">{c.alguemDoFluengo}</span>
      </span>
    );
  }
  const name = person.fluiName ?? person.publicId;
  return (
    <span className="person-badge">
      <span className="person-initial" aria-hidden="true">
        {person.initial}
      </span>
      <span className="person-text">
        <span className="person-name">{name}</span>
        {person.fluiName && <span className="person-id">{person.publicId}</span>}
        {person.country && <CountryFlag country={person.country} />}
      </span>
      {person.badges.length > 0 && (
        <span className="person-badges">
          {person.badges.slice(0, 3).map((badge) => (
            <BadgeIcon
              key={`${badge.kind}-${badge.language ?? 'all'}-${badge.week}`}
              badge={badge}
              size={26}
            />
          ))}
        </span>
      )}
    </span>
  );
}

export default PersonBadge;
