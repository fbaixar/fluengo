import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sceneFor } from './scenes.ts';

const courses = ['en', 'es-co', 'en-es', 'pt-BR'] as const;
const levels = [
  ['pre-a1', 4],
  ['a1', 10],
  ['a2', 15],
] as const;

const unitIds = (course: string) =>
  levels.flatMap(([level, count]) =>
    Array.from(
      { length: count },
      (_, index) => `${course}-${level}-u${String(index + 1).padStart(2, '0')}`,
    ),
  );

const newIds = (course: 'en' | 'es-co') => [
  `${course}-a1-u06`,
  ...Array.from({ length: 4 }, (_, index) => `${course}-a1-u${String(index + 7).padStart(2, '0')}`),
  ...Array.from(
    { length: 15 },
    (_, index) => `${course}-a2-u${String(index + 1).padStart(2, '0')}`,
  ),
];

const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe('cenas das unidades', () => {
  it('dá cena própria a todas as unidades dos quatro cursos', () => {
    const fallback = sceneFor('unidade-nova');
    for (const course of courses) {
      for (const id of unitIds(course)) {
        expect(sceneFor(id).place, id).not.toBe(fallback.place);
      }
    }
  });

  it('não repete lugar no mesmo curso e reaproveita as cenas de en em en-es', () => {
    for (const course of courses) {
      const scenes = unitIds(course).map((id) => sceneFor(id));
      expect(new Set(scenes.map((scene) => scene.place)).size, course).toBe(scenes.length);
    }
    for (const id of unitIds('en')) {
      expect(sceneFor(id.replace(/^en-/, 'en-es-')), id).toEqual(sceneFor(id));
    }
  });

  it('mantém landmark e matiz distintos nas vizinhas novas', () => {
    for (const sequence of [newIds('en'), newIds('es-co'), unitIds('pt-BR')]) {
      for (let index = 1; index < sequence.length; index++) {
        const previous = sceneFor(sequence[index - 1]!);
        const next = sceneFor(sequence[index]!);
        expect(next.landmark, sequence[index]).not.toBe(previous.landmark);
        expect(hueGap(next.hue, previous.hue), sequence[index]).toBeGreaterThanOrEqual(15);
      }
    }
  });
});

describe('cenas do app Android', () => {
  const source = readFileSync(
    new URL('../../../android/app/src/main/java/app/fluengo/ui/Scenes.kt', import.meta.url),
    'utf8',
  );
  const entries = new Map<
    string,
    { hue: number; landmark: string; water: boolean; palm: boolean }
  >();
  for (const line of source.split('\n')) {
    const match = line.match(/"([^"]+)" to Scene\((\d+)f, Landmark\.(\w+)([^)]*)\)/);
    if (!match) continue;
    const flags = match[4]!;
    entries.set(match[1]!, {
      hue: Number(match[2]),
      landmark: match[3]!.toLowerCase(),
      water: flags.includes('water = true'),
      palm: flags.includes('palm = true'),
    });
  }
  const sceneOf = (id: string) =>
    entries.get(id) ??
    (id.startsWith('en-es-') ? entries.get(`en-${id.slice('en-es-'.length)}`) : undefined);

  it('acompanha as cenas do site em matiz, marco, água e palmeira', () => {
    expect(entries.size).toBeGreaterThanOrEqual(29 * 3);
    for (const course of courses) {
      for (const id of unitIds(course)) {
        const site = sceneFor(id);
        expect(sceneOf(id), id).toEqual({
          hue: site.hue,
          landmark: site.landmark,
          water: Boolean(site.water),
          palm: Boolean(site.palm),
        });
      }
    }
  });
});
