import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale } from '../language/locale.ts';
import { copy } from '../language/messages/community.ts';
import { buildReminderIcs, foldIcsLine, isValidReminderTime } from './ics.ts';

const encoder = new TextEncoder();
afterEach(() => applyLocale(null));

const linesOf = (content: string) => content.split('\r\n').slice(0, -1);
const bytes = (line: string) => encoder.encode(line).length;

describe('arquivo .ics do lembrete', () => {
  it('gera evento diário com alarme, horário local flutuante, CRLF e linhas de até 75 octetos', () => {
    applyLocale('pt-BR');
    const now = new Date(2026, 11, 29, 10, 0, 0);
    const content = buildReminderIcs({
      time: '19:30',
      summary: copy().lembreteResumo,
      description: copy().lembreteDescricao,
      alarm: copy().lembreteAlarme,
      now,
    });
    expect(content).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
    expect(content.endsWith('\r\n')).toBe(true);
    expect(content.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    const lines = linesOf(content);
    for (const line of lines) {
      expect(bytes(line)).toBeLessThanOrEqual(75);
      expect(line).not.toMatch(/[\r\n]/);
    }
    expect(lines).toContain('DTSTART:20261229T193000');
    expect(lines).toContain('DTEND:20261229T194000');
    expect(lines).toContain('RRULE:FREQ=DAILY');
    expect(lines).toContain('BEGIN:VALARM');
    expect(lines).toContain('ACTION:DISPLAY');
    expect(lines).toContain('TRIGGER:PT0M');
    expect(lines).not.toContain('METHOD:PUBLISH');
    expect(content).not.toContain('METHOD:');
    expect(lines).toContain('SUMMARY:Praticar idiomas no Fluengo');
    expect(lines).toContain('DESCRIPTION:Lembrete diário para fazer uma lição no Fluengo.');
    expect(lines).toContain('DESCRIPTION:Hora de praticar no Fluengo!');
    expect(lines.some((line) => /^DTSTAMP:\d{8}T\d{6}Z$/.test(line))).toBe(true);
    expect(lines.find((line) => line.startsWith('DTSTART'))).not.toMatch(/Z|TZID/);
  });

  it('usa os textos em espanhol', () => {
    applyLocale('es-CO');
    const content = buildReminderIcs({
      time: '07:05',
      summary: copy().lembreteResumo,
      description: copy().lembreteDescricao,
      alarm: copy().lembreteAlarme,
      now: new Date(2026, 11, 29, 10, 0, 0),
    });
    expect(content).toContain('SUMMARY:Practicar idiomas en Fluengo');
    expect(content).toContain('DESCRIPTION:Recordatorio diario para hacer una lección en Fluengo.');
    expect(content).toContain('DESCRIPTION:¡Hora de practicar en Fluengo!');
    expect(content).toContain('DTSTART:20261229T070500');
  });

  it('dobra linhas longas sem partir caractere acentuado e escapa texto', () => {
    const long = `Olá, mundo; teste ${'é'.repeat(80)}`;
    const folded = foldIcsLine(`SUMMARY:${long}`);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    for (const part of parts) {
      expect(bytes(part)).toBeLessThanOrEqual(75);
      expect(() => decoder.decode(encoder.encode(part))).not.toThrow();
    }
    expect(parts[0]!.startsWith('SUMMARY:')).toBe(true);
    for (const part of parts.slice(1)) expect(part.startsWith(' ')).toBe(true);
    const unfolded =
      parts[0]! +
      parts
        .slice(1)
        .map((part) => part.slice(1))
        .join('');
    expect(unfolded).toBe(`SUMMARY:${long}`);

    const escaped = buildReminderIcs({
      time: '08:00',
      summary: 'A, B; C\\D',
      description: 'linha 1\nlinha 2',
      alarm: 'agora',
      now: new Date(2026, 11, 29, 10, 0, 0),
    });
    expect(escaped).toContain('SUMMARY:A\\, B\\; C\\\\D');
    expect(escaped).toContain('DESCRIPTION:linha 1\\nlinha 2');
  });

  it('recusa horário inválido', () => {
    expect(isValidReminderTime('19:30')).toBe(true);
    expect(isValidReminderTime('24:00')).toBe(false);
    expect(isValidReminderTime('')).toBe(false);
    expect(() =>
      buildReminderIcs({
        time: '99:99',
        summary: 'x',
        description: 'x',
        alarm: 'x',
      }),
    ).toThrow(RangeError);
  });
});
