/**
 * The numbers behind You (design board 5). Missing is never zero: every figure is undefined when there is
 * nothing logged for it, and an average counts only the days that have a value.
 */
import { addDays, daysBetween, dayKey, weekStart, type DayKey } from './dates';
import { sleepMinutes, totalsFor } from './rings';
import type { Day, FoodEntry, Measurement, SetEntry, Settings, TrainingSession } from './types';
import { dayRings } from '../state/derived';

export interface YouInput {
  today: DayKey;
  settings: Settings;
  days: Day[];
  entries: FoodEntry[];
  sessions: TrainingSession[];
  sets: SetEntry[];
  measurements: Measurement[];
}

export type MeasureKey = 'weight' | 'waist' | 'steps' | 'sleep' | 'protein' | 'kcal' | 'sets';
export type Values = Map<DayKey, number>;

/** Daily averages compare the first 30 days with the last 30 full days; each needs this many logged. */
export const SPAN = 30;
export const MIN_IN_SPAN = 5;

/** The first day with anything logged, or the day the app was set up. */
export function startDay(i: Pick<YouInput, 'today' | 'settings' | 'days' | 'entries' | 'sessions' | 'measurements'>): DayKey {
  let first = dayKey(new Date(i.settings.createdAt));
  for (const list of [i.days, i.entries, i.sessions, i.measurements]) for (const x of list) if (x.date < first) first = x.date;
  return first > i.today ? i.today : first;
}

/** Relaxed waist once there are two of them, else the older tucked series. The two are never mixed. */
export function waistKey(ms: Measurement[]): 'waistRelaxed' | 'waistStanding' {
  return ms.filter((m) => m.waistRelaxed !== undefined).length >= 2 || !ms.some((m) => m.waistStanding !== undefined) ? 'waistRelaxed' : 'waistStanding';
}

export function seriesOf(k: MeasureKey, i: Pick<YouInput, 'days' | 'entries' | 'sets' | 'measurements'>): Values {
  const out: Values = new Map();
  if (k === 'weight') for (const d of i.days) { if (d.weightKg !== undefined) out.set(d.date, d.weightKg); }
  else if (k === 'steps') for (const d of i.days) { if (d.steps !== undefined) out.set(d.date, d.steps); }
  else if (k === 'sleep') for (const d of i.days) { if (d.sleep) out.set(d.date, sleepMinutes(d.sleep.asleep, d.sleep.woke)); }
  else if (k === 'waist') {
    const key = waistKey(i.measurements);
    for (const m of [...i.measurements].sort((a, b) => a.at - b.at)) if (m[key] !== undefined) out.set(m.date, m[key]!);
  } else if (k === 'sets') for (const s of i.sets) out.set(s.date, (out.get(s.date) ?? 0) + 1);
  else {
    const by = new Map<DayKey, FoodEntry[]>();
    for (const e of i.entries) by.set(e.date, [...(by.get(e.date) ?? []), e]);
    for (const [date, list] of by) {
      const t = totalsFor(undefined, list);
      const v = k === 'kcal' ? t.kcal : t.protein;
      if (v > 0) out.set(date, v);
    }
  }
  return out;
}

export const sorted = (v: Values): [DayKey, number][] => [...v].sort((a, b) => a[0].localeCompare(b[0]));

export function meanBetween(v: Values, from: DayKey, to: DayKey, min = 1): number | undefined {
  let n = 0, sum = 0;
  for (const [d, x] of v) if (d >= from && d <= to) { n++; sum += x; }
  return n >= min ? sum / n : undefined;
}

export interface Change { from: number; to: number; delta: number; fromDate?: DayKey; toDate?: DayKey }

/** Weight and waist: the first reading against the latest. */
export function bodyChange(v: Values): Change | undefined {
  const list = sorted(v);
  if (list.length < 2) return undefined;
  const [fromDate, from] = list[0];
  const [toDate, to] = list[list.length - 1];
  return { from, to, delta: to - from, fromDate, toDate };
}

/** Steps, sleep, protein: the first 30 days against the last 30 full days. Needs the two not to overlap. */
export function dailyChange(v: Values, start: DayKey, today: DayKey): Change | undefined {
  if (daysBetween(start, today) < SPAN * 2) return undefined;
  const from = meanBetween(v, start, addDays(start, SPAN - 1), MIN_IN_SPAN);
  const to = meanBetween(v, addDays(today, -SPAN), addDays(today, -1), MIN_IN_SPAN);
  return from === undefined || to === undefined ? undefined : { from, to, delta: to - from };
}

export function totals(i: YouInput) {
  const done = i.sessions.filter((s) => s.status === 'done');
  const stepDays = i.days.filter((d) => d.steps !== undefined);
  return {
    days: daysBetween(startDay(i), i.today) + 1,
    steps: stepDays.length ? stepDays.reduce((n, d) => n + d.steps!, 0) : undefined,
    workouts: done.length,
    sets: i.sets.length,
  };
}

/** Rings closed on each day that has anything logged; other days are absent. */
export function ringsByDay(i: Pick<YouInput, 'settings' | 'days' | 'entries'>): Map<DayKey, number> {
  const food = new Map<DayKey, FoodEntry[]>();
  for (const e of i.entries) food.set(e.date, [...(food.get(e.date) ?? []), e]);
  const out = new Map<DayKey, number>();
  const dates = new Set([...i.days.map((d) => d.date), ...food.keys()]);
  const dayBy = new Map(i.days.map((d) => [d.date, d]));
  for (const date of dates) {
    const { rings } = dayRings(i.settings, date, dayBy.get(date), food.get(date) ?? []);
    out.set(date, [rings.kcal, rings.protein, rings.steps, rings.sleep].filter((r) => r?.closed).length);
  }
  return out;
}

export interface LiftRecord { exercise: string; kg: number; reps: number; date: DayKey; wasKg: number; wasDate: DayKey }

/** Each lift's best load, with where it started. Only lifts that have gone up appear. Newest first. */
export function liftRecords(sets: SetEntry[]): LiftRecord[] {
  const by = new Map<string, SetEntry[]>();
  for (const s of [...sets].sort((a, b) => a.at - b.at)) {
    if (s.loadKg === null || !s.loadKg || !s.reps) continue;
    by.set(s.exercise, [...(by.get(s.exercise) ?? []), s]);
  }
  const out: LiftRecord[] = [];
  for (const [exercise, list] of by) {
    const first = list[0];
    const best = list.reduce((b, s) => (s.loadKg! > b.loadKg! || (s.loadKg === b.loadKg && s.reps! > b.reps!) ? s : b));
    if (best.loadKg! > first.loadKg!) out.push({ exercise, kg: best.loadKg!, reps: best.reps!, date: best.date, wasKg: first.loadKg!, wasDate: first.date });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export interface Span { from: DayKey; to: DayKey; steps?: number; stepsByDay: (number | undefined)[]; workouts: number; sets: number }

export function spanStats(i: Pick<YouInput, 'days' | 'sessions' | 'sets'>, from: DayKey, to: DayKey): Span {
  const dayBy = new Map(i.days.map((d) => [d.date, d]));
  const stepsByDay: (number | undefined)[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) stepsByDay.push(dayBy.get(d)?.steps);
  const known = stepsByDay.filter((x): x is number => x !== undefined);
  return {
    from, to, stepsByDay,
    steps: known.length ? known.reduce((a, b) => a + b, 0) : undefined,
    workouts: i.sessions.filter((s) => s.status === 'done' && s.date >= from && s.date <= to).length,
    sets: i.sets.filter((s) => s.date >= from && s.date <= to).length,
  };
}

/** The last full week, Monday to Sunday. */
export const lastWeek = (today: DayKey): [DayKey, DayKey] => [addDays(weekStart(today), -7), addDays(weekStart(today), -1)];

export interface Era { n: number; from: DayKey; to: DayKey; name: string; current: boolean; /** Set for an era you started yourself. */ id?: string }

/**
 * Eras are the stretches between changes to your targets, named by the plan's phase where it has a name.
 * An era you started yourself cuts in at its first day; if it has an end, the stretch after it goes by the targets again.
 */
export function eras(settings: Pick<Settings, 'targets' | 'myEras'>, start: DayKey, today: DayKey): Era[] {
  const records = [...settings.targets].filter((r) => r.from <= today).sort((a, b) => a.from.localeCompare(b.from));
  const cuts = new Map<DayKey, { name?: string; id?: string }>();
  const at = (d: DayKey) => (d < start ? start : d);
  for (const r of records) cuts.set(at(r.from), { name: r.name });
  if (![...cuts.keys()].some((d) => d <= start)) cuts.set(start, {});
  const mine = [...(settings.myEras ?? [])].filter((e) => e.from <= today && (!e.to || e.to >= start)).sort((a, b) => a.from.localeCompare(b.from));
  for (const e of mine) {
    cuts.set(at(e.from), { name: e.name, id: e.id });
    if (e.to && e.to < today && !cuts.has(addDays(e.to, 1))) cuts.set(addDays(e.to, 1), { name: records.filter((r) => r.from <= addDays(e.to!, 1)).pop()?.name });
  }
  const froms = [...cuts].sort(([a], [b]) => a.localeCompare(b));
  return froms.map(([from, c], k) => ({
    n: k + 1,
    from,
    to: k + 1 < froms.length ? addDays(froms[k + 1][0], -1) : today,
    name: c.name?.trim() || (k === 0 ? 'The beginning' : 'New targets'),
    current: k === froms.length - 1,
    ...(c.id ? { id: c.id } : {}),
  }));
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const roman = (n: number) => ROMAN[n - 1] ?? String(n);
