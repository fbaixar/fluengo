// País e participação na comunidade: os mesmos campos no cadastro e no Perfil.
import { countrySchema } from '@fluengo/contracts';
import { copy } from '../language/messages/community.ts';
import { countryName, countryOptions } from './countries.ts';
import { uiLocale } from '../language/locale.ts';
import './community.css';

export interface CountrySelectProps {
  id: string;
  value: string | null;
  onChange: (next: string | null) => void;
  disabled?: boolean | undefined;
}

export function CountrySelect({ id, value, onChange, disabled }: CountrySelectProps) {
  const locale = uiLocale();
  const options = countryOptions(locale);
  const list =
    value && !options.some((option) => option.code === value)
      ? [...options, { code: value, name: countryName(value, locale) }]
      : options;
  return (
    <div className="flu-account-field">
      <label className="flu-account-label" htmlFor={id}>
        {copy().paisOpcional}
      </label>
      <select
        id={id}
        className="flu-account-input community-select"
        value={value ?? ''}
        disabled={disabled}
        onChange={(event) => {
          const parsed = countrySchema.safeParse(event.target.value);
          onChange(parsed.success ? parsed.data : null);
        }}
      >
        <option value="">{copy().prefiroNaoDizer}</option>
        {list.map((option) => (
          <option key={option.code} value={option.code}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export interface ProfileFieldsProps {
  idPrefix: string;
  country: string | null;
  community: boolean;
  onChange: (country: string | null, community: boolean) => void;
  disabled?: boolean;
}

export function ProfileFields({
  idPrefix,
  country,
  community,
  onChange,
  disabled,
}: ProfileFieldsProps) {
  const c = copy();
  return (
    <div className="community-fields">
      <CountrySelect
        id={`${idPrefix}-country`}
        value={country}
        disabled={disabled}
        onChange={(next) => onChange(next, community)}
      />
      <label className="flu-account-checkbox community-checkbox">
        <input
          type="checkbox"
          checked={community}
          disabled={disabled}
          onChange={(event) => onChange(country, event.target.checked)}
        />
        <span>
          <strong>{c.queroAparecer}</strong>
          <span className="community-detail">{c.oQueOsOutrosVeem}</span>
        </span>
      </label>
    </div>
  );
}
