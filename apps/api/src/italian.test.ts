import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import { fakeProvider } from './conversation/fake.ts';
import { loadCatalog } from './catalog.ts';

const courses = [
  { id: 'it', title: 'Italiano', from: 'pt-BR', locale: 'it-IT', levels: ['pre-a1'] },
  { id: 'it-es', title: 'Italiano', from: 'es-CO', locale: 'it-IT', levels: ['pre-a1'] },
  { id: 'it-en', title: 'Italian', from: 'en-US', locale: 'it-IT', levels: ['pre-a1'] },
];

const root = mkdtempSync(join(tmpdir(), 'fluengo-italiano-'));
for (const course of courses) {
  const file = join(root, course.id, 'course.json');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(course));
}
afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(() => vi.unstubAllEnvs());

it('esconde os cursos de italiano até FLUENGO_ITALIAN=1', async () => {
  vi.stubEnv('FLUENGO_ENGLISH', '0');
  vi.stubEnv('FLUENGO_ITALIAN', '0');
  const off = loadCatalog(root);
  expect(off.allCourses().body.courses).toEqual([]);
  expect(off.courses('pt-BR').body.courses).toEqual([]);
  expect(off.course('it')).toBeUndefined();
  expect(off.lesson('it-pre-a1-u01-l01')).toBeUndefined();

  vi.stubEnv('FLUENGO_ENGLISH', '1');
  vi.stubEnv('FLUENGO_ITALIAN', '1');
  const on = loadCatalog(root);
  expect(on.courses('pt-BR').body.courses.map((course) => course.id)).toEqual(['it']);
  expect(on.courses('es-CO').body.courses.map((course) => course.id)).toEqual(['it-es']);
  expect(on.courses('en-US').body.courses.map((course) => course.id)).toEqual(['it-en']);
  expect(on.course('it')?.body.course).toMatchObject({ locale: 'it-IT' });

  const provider = fakeProvider();
  const input = {
    target: 'it-IT',
    learner: 'pt-BR',
    levels: [],
    messages: [{ from: 'student' as const, text: 'ciao' }],
  };
  expect(await provider.turn(input, new AbortController().signal)).toMatchObject({
    reply: { text: 'Che bello! Cosa ti piace fare?' },
  });
  vi.unstubAllEnvs();
});
