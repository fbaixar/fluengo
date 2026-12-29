// Arquivo de agenda (.ics) gerado no navegador: evento diário, horário local flutuante, alarme,
// linhas com CRLF e no máximo 75 octetos por linha (RFC 5545).
export interface ReminderIcs {
  time: string;
  summary: string;
  description: string;
  alarm: string;
  now?: Date;
}

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidReminderTime(time: string): boolean {
  return timePattern.test(time);
}

function pad(value: number, size = 2): string {
  return String(value).padStart(size, '0');
}

function localStamp(date: Date): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function utcStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function escapeText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replace(/\r?\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Dobra a linha em pedaços de até 75 octetos, sem partir caractere UTF-8. */
export function foldIcsLine(line: string): string {
  const pieces: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      pieces.push(current);
      current = ' ';
      bytes = 1;
    }
    current += char;
    bytes += size;
  }
  pieces.push(current);
  return pieces.join('\r\n');
}

export function buildReminderIcs({
  time,
  summary,
  description,
  alarm,
  now = new Date(),
}: ReminderIcs): string {
  const match = timePattern.exec(time);
  if (!match) throw new RangeError('invalid time');
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fluengo//Lembrete diario//PT-BR',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:fluengo-lembrete@fluengo.app',
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${localStamp(start)}`,
    // Duração, e não hora do fim: no dia em que o relógio volta, o fim cairia antes do começo.
    'DURATION:PT10M',
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    'RRULE:FREQ=DAILY',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(alarm)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function downloadReminderIcs(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
}
