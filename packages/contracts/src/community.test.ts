import { expect, it } from 'vitest';
import { badgeSchema, errorReportRequestSchema, postRequestSchema } from './index.ts';

const id = '8b0f6a3e-2f5a-4c1e-9d0b-1a2b3c4d5e6f';

it('recusa o que o PostgreSQL não grava', () => {
  expect(postRequestSchema.safeParse({ id, text: 'Uma dúvida' }).success).toBe(true);
  expect(postRequestSchema.safeParse({ id, text: 'Uma\0 dúvida' }).success).toBe(false);
  const report = {
    id,
    course: 'en',
    lessonId: 'en-pre-a1-u01-l01',
    lessonVersion: 'a'.repeat(64),
    kind: 'text',
  };
  expect(errorReportRequestSchema.safeParse(report).success).toBe(true);
  for (const bad of [{ lessonId: 'a\0' }, { stepId: 'a\0' }, { note: 'a\0' }]) {
    expect(errorReportRequestSchema.safeParse({ ...report, ...bad }).success).toBe(false);
  }
});

it('só a semana completa não tem idioma', () => {
  const badge = { week: '2026-12-28', weekNumber: 53 };
  expect(badgeSchema.safeParse({ ...badge, kind: 'gold', language: 'en' }).success).toBe(true);
  expect(badgeSchema.safeParse({ ...badge, kind: 'gold', language: null }).success).toBe(false);
  expect(badgeSchema.safeParse({ ...badge, kind: 'full-week', language: null }).success).toBe(true);
});
