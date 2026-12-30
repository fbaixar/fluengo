import { useState } from 'react';
import { copy } from '../language/messages/lesson.ts';
import { readSpeed, saveSpeed, speeds } from './speed.ts';

/** Escolha da velocidade; vale a partir do próximo toque em ouvir. */
export function SpeedPicker() {
  const [speed, setSpeed] = useState(readSpeed);
  return (
    <label className="speed-picker">
      {copy().velocidade}{' '}
      <select
        value={speed}
        onChange={(event) => {
          const next = Number(event.target.value);
          saveSpeed(next);
          setSpeed(next);
        }}
      >
        {speeds.map((value) => (
          <option key={value} value={value}>
            {`${String(value).replace('.', ',')}x`}
          </option>
        ))}
      </select>
    </label>
  );
}
