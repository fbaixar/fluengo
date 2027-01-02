import { expect, it, vi } from 'vitest';
import { requestLocale } from './locale.ts';
import { HttpError } from './errors.ts';
import { messagesFor } from './mail.ts';
import { localeInRanges, parseRanges } from './geo.ts';
import { fakeProvider } from './conversation/fake.ts';
import type { FastifyRequest } from 'fastify';

it('habilita inglês apenas com a chave', async () => {
  const request = { headers: { 'accept-language': 'en-US, es;q=0.5' } } as FastifyRequest;
  const ranges = parseRanges('33554432,33554687,US');
  vi.stubEnv('FLUENGO_ENGLISH', '0');
  expect(requestLocale(request)).toBe('es-CO');
  expect(localeInRanges(ranges, '2.0.0.1')).toBeNull();
  vi.stubEnv('FLUENGO_ENGLISH', '1');
  expect(requestLocale(request)).toBe('en-US');
  expect(localeInRanges(ranges, '2.0.0.1')).toBe('en-US');
  expect(new HttpError('NOT_FOUND').body('en-US').error.message).toBe("We couldn't find that.");
  expect(messagesFor('en-US').registrationCode('a', '123456').subject).toContain('Your code');
  const input = {
    target: 'es-CO',
    learner: 'en-US',
    levels: [],
    messages: [{ from: 'student' as const, text: 'hello' }],
  };
  const provider = fakeProvider();
  expect(await provider.turn(input, new AbortController().signal)).toMatchObject({
    reply: { translation: 'Nice! What do you like to do?' },
  });
  expect(await provider.summary(input, new AbortController().signal)).toMatchObject({
    corrections: [{ why: 'Example from the test provider.' }],
  });
  vi.unstubAllEnvs();
});

it('ativa it-IT como idioma do aluno independentemente do curso de italiano', () => {
  const request = { headers: { 'accept-language': 'it-CH, es;q=0.5' } } as FastifyRequest;
  const ranges = parseRanges('33554432,33554687,IT');
  try {
    vi.stubEnv('FLUENGO_ITALIAN_UI', '0');
    expect(requestLocale(request)).toBe('es-CO');
    expect(localeInRanges(ranges, '2.0.0.1')).toBeNull();
    vi.stubEnv('FLUENGO_ITALIAN_UI', '1');
    expect(requestLocale(request)).toBe('it-IT');
    expect(localeInRanges(ranges, '2.0.0.1')).toBe('it-IT');
    expect(new HttpError('NOT_FOUND').body('it-IT').error.message).toBe('Elemento non trovato.');
    expect(messagesFor('it-IT').registrationCode('a', '123456').subject).toContain('Il tuo codice');
  } finally {
    vi.unstubAllEnvs();
  }
});
