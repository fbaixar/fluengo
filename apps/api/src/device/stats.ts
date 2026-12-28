// Estatística própria, agregada por dia, só de quem aceitou. Sem rota: só o comando do servidor.
import { eq } from 'drizzle-orm';
import type { Orm } from '../db/client.ts';
import { dailyLessons, deviceDays, devices } from '../db/schema.ts';
import { serverDay } from './day.ts';

type Counts = Record<string, number>;

export interface DayStats {
  day: string;
  active: number;
  new: number;
  platforms: Counts;
  locales: Counts;
  courses: Counts;
  lessons: Counts;
  /** Dos novos do dia, quantos voltaram 1 e 7 dias depois; `null` se esse dia não chegou. */
  returnedAfter1: number | null;
  returnedAfter7: number | null;
}

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const tally = (values: string[]) =>
  values.reduce<Counts>((counts, value) => {
    counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});

export async function deviceStats(db: Orm, now: Date): Promise<DayStats[]> {
  const accepted = await db
    .select({
      id: devices.id,
      platform: devices.platform,
      locale: devices.locale,
      firstDay: devices.firstDay,
    })
    .from(devices)
    .where(eq(devices.statisticsConsent, true));
  const known = new Map(accepted.map((device) => [device.id, device]));
  const marks = (await db.select().from(deviceDays)).filter((row) => known.has(row.deviceId));
  const lessons = await db.select().from(dailyLessons);
  const today = serverDay(now);

  const activity = new Set(marks.filter((m) => !m.course).map((m) => `${m.deviceId}/${m.day}`));
  const days = new Set([
    ...marks.map((mark) => mark.day),
    ...lessons.map((row) => row.day),
    ...accepted.map((device) => device.firstDay),
  ]);

  return [...days].sort().map((day) => {
    const active = marks.filter((m) => m.day === day && !m.course);
    const fresh = accepted.filter((device) => device.firstDay === day);
    const returned = (after: number) => {
      const then = addDays(day, after);
      if (then > today) return null;
      return fresh.filter((device) => activity.has(`${device.id}/${then}`)).length;
    };
    return {
      day,
      active: active.length,
      new: fresh.length,
      platforms: tally(active.map((m) => known.get(m.deviceId)!.platform)),
      locales: tally(active.map((m) => known.get(m.deviceId)!.locale)),
      courses: tally(marks.flatMap((m) => (m.day === day && m.course ? [m.course] : []))),
      lessons: Object.fromEntries(
        lessons.filter((row) => row.day === day).map((row) => [row.course, row.completed]),
      ),
      returnedAfter1: returned(1),
      returnedAfter7: returned(7),
    };
  });
}
