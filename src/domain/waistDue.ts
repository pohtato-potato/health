import { addDays, weekStart, type DayKey } from './dates';
import type { Measurement } from './types';

type Reading = Pick<Measurement, 'date' | 'at' | 'waistStanding' | 'waistRelaxed'> & { id?: string };

const hasWaist = (m: Pick<Measurement, 'waistStanding' | 'waistRelaxed'>) => m.waistStanding !== undefined || m.waistRelaxed !== undefined;

/**
 * The waist is due on Monday (the coach's day) and stays due until a reading, tucked or relaxed, is saved with a date
 * in that Monday-to-Sunday week.
 */
export function waistDue(today: DayKey, measurements: Reading[]): boolean {
  const from = weekStart(today);
  const to = addDays(from, 6);
  return !measurements.some((m) => hasWaist(m) && m.date >= from && m.date <= to);
}

/**
 * The "Waist to come" row on Today: the waist is still due and the morning log is already saved (until then it sits
 * inside the morning log). Rest days and a closed day are left alone, like the weigh-in row.
 */
export function waistToCome(i: { today: DayKey; measurements: Reading[]; morningDone: boolean; momentKind: string }): boolean {
  return i.morningDone && !['rest', 'closed'].includes(i.momentKind) && waistDue(i.today, i.measurements);
}

/**
 * The weekly story for week W (Monday) counts a tucked waist dated W to Sunday, or on the Monday after: a Monday
 * reading closes the week that just ended. `before` is the last reading earlier than W, for "last time".
 */
export function storyWaist<T extends Pick<Measurement, 'date' | 'at' | 'waistStanding'>>(week: DayKey, measurements: T[]): { thisWeek?: T; before?: T } {
  const to = addDays(week, 7);
  const tucked = measurements.filter((m) => m.waistStanding !== undefined);
  const newest = (a: T, b: T) => b.date.localeCompare(a.date) || b.at - a.at;
  const thisWeek = tucked.filter((m) => m.date >= week && m.date <= to).sort(newest)[0];
  const before = tucked.filter((m) => m.date < week).sort(newest)[0];
  return { thisWeek, before };
}

/** A waist reading entered in the morning log: merged into that day's measurement if there is one, else a new one. */
export function mergeWaist(existing: Measurement[], date: DayKey, patch: { waistStanding?: number; waistRelaxed?: number }, at: number, newId: string): Measurement {
  const same = existing.filter((m) => m.date === date).sort((a, b) => b.at - a.at)[0];
  const out: Measurement = { ...(same ?? { id: newId, date }), at } as Measurement;
  if (patch.waistStanding !== undefined) out.waistStanding = patch.waistStanding;
  if (patch.waistRelaxed !== undefined) out.waistRelaxed = patch.waistRelaxed;
  return out;
}
