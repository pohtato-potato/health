import { addDays, dayRange, weekday, type DayKey } from '../../domain/dates';
import { fmtDayMonth, fmtInt } from '../../domain/format';
import { ALL_STATES, ALL_STOPS, CHAPTERS, chapterAt, kmFromSteps, statesReached } from '../../domain/walk';
import type { Day } from '../../domain/types';
import { STOPS } from '../content';
import type { SmallStop } from '../content/types';
import { pointAtKm } from '../mapView';
import { stepsByDay } from '../runs';

/**
 * The walk, one day at a time, as the map draws it. It only reads: the distance is the same sum of saved steps the
 * rest of the app uses, and every stretch of trail is cut from that running total.
 */
export interface WalkDays {
  today: DayKey;
  /** Every day from the first one walked to today. */
  dates: DayKey[];
  /** Km walked on each of those days. */
  dayKm: number[];
  /** Whether any steps were logged on each of those days: without them, 0 km isn't a fact. */
  logged: boolean[];
  /** Km from Delhi at the end of each of those days. */
  total: number[];
  /** Km from Delhi now. */
  km: number;
}

export function walkDays(days: Pick<Day, 'date' | 'steps'>[], start: DayKey, today: DayKey): WalkDays {
  const steps = stepsByDay(days);
  const km = kmFromSteps([...steps.values()].reduce((a, b) => a + b, 0));
  const first = [...steps.keys(), start, today].reduce((a, b) => (b < a ? b : a));
  const dates = dayRange(first, today);
  const dayKm = dates.map((d) => kmFromSteps(steps.get(d) ?? 0));
  const logged = dates.map((d) => steps.has(d));
  // Steps saved for a later day (a clock set back) still count, on today's piece.
  for (const [d, s] of steps) if (d > today) { dayKm[dayKm.length - 1] += kmFromSteps(s); logged[logged.length - 1] = true; }
  let run = 0;
  const total = dayKm.map((k) => (run += k));
  total[total.length - 1] = km;
  return { today, dates, dayKm, logged, total, km };
}

/** The day a km was passed, or undefined if it hasn't been. */
export function passedOn(w: WalkDays, km: number): DayKey | undefined {
  if (km > w.km) return undefined;
  const i = w.total.findIndex((t) => t >= km);
  return w.dates[i < 0 ? w.dates.length - 1 : i];
}

export const PLACES: SmallStop[] = [...STOPS].sort((a, b) => a.km - b.km);
export const placeById = (id: string | null | undefined) => PLACES.find((p) => p.id === id);
export const nextPlace = (km: number) => PLACES.find((p) => p.km > km);

export interface City {
  id: string;
  name: string;
  km: number;
  chapter: number;
}
export const CITY_LIST: City[] = ALL_STOPS.map((s) => ({ id: `c-${s.name}-${s.km}`, name: s.name, km: s.km, chapter: s.chapter }));
export const nextCity = (km: number) => CITY_LIST.find((c) => c.km > km);

/** Every state and territory, once, with the km where the road first enters it. */
export const STATE_KM = new Map<string, number>();
for (const s of ALL_STATES) if (!STATE_KM.has(s.name)) STATE_KM.set(s.name, s.km);

export const stateAt = (km: number) => [...statesReached(km)].sort((a, b) => b.km - a.km)[0]?.name ?? 'Delhi';

/** "in about 5 weeks": when a km comes at your usual pace. */
export function inDays(kmAway: number, usualKm: number): string {
  const d = Math.max(1, Math.ceil(kmAway / Math.max(usualKm, 0.1)));
  if (d === 1) return 'tomorrow';
  if (d < 14) return `in about ${d} days`;
  if (d < 75) return `in about ${Math.round(d / 7)} weeks`;
  if (d < 500) return `in about ${Math.round(d / 30)} months`;
  return `in about ${(d / 365).toFixed(1)} years`;
}

export const kmAhead = (from: number, to: number) => Math.max(1, Math.ceil(to - from));

/** "Passed 3 Dec" or "120 km ahead". */
export function whenLine(w: WalkDays, km: number): string {
  if (km > w.km) return `${fmtInt(kmAhead(w.km, km))} km ahead`;
  if (km <= 0) return 'Where you began';
  return `Passed ${fmtDayMonth(passedOn(w, km)!)}`;
}

/** Days from today to the coming Sunday, never tomorrow (which is marked on its own). */
export function daysToSunday(today: DayKey): number {
  const d = 6 - weekday(today);
  return d < 2 ? d + 7 : d;
}

/** The road between two km, through every city between them. */
export function roadBetween(a: number, b: number): [number, number][] {
  return [a, ...ALL_STOPS.filter((s) => s.km > a && s.km < b).map((s) => s.km), b].map(pointAtKm);
}

export const chapterProgress = (km: number) =>
  CHAPTERS.map((c) => ({ name: c.name, start: c.start, end: c.end, done: Math.max(0, Math.min(1, (km - c.start) / (c.end - c.start))) }));

export const chapterCities = (km: number) => CITY_LIST.filter((c) => c.chapter === chapterAt(km).n);

/** The last seven days, oldest first. */
export function lastSeven(w: WalkDays): { date: DayKey; km: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(w.today, i - 6);
    return { date, km: w.dayKm[w.dates.indexOf(date)] ?? 0 };
  });
}
