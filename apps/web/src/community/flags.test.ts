/// <reference types="node" />
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { countryOptions } from './countries.ts';

describe('bandeiras dos países', () => {
  it('todo país da lista tem o SVG 3x2 em public/flags', () => {
    const dir = resolve(import.meta.dirname, '../../public/flags');
    const missing = countryOptions('pt-BR')
      .filter((option) => !existsSync(resolve(dir, `${option.code}.svg`)))
      .map((option) => option.code);
    expect(missing).toEqual([]);
  });
});
