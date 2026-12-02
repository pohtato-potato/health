import type { DayKey } from './dates';
import { stepsFromKm } from './walk';

/** Treadmill, walking, cycling and the cross-trainer. Walk and treadmill add steps to the day. */
export type CardioKind = 'treadmill' | 'walk' | 'cycle' | 'cross-trainer';
export const CARDIO_KINDS: CardioKind[] = ['treadmill', 'walk', 'cycle', 'cross-trainer'];
export const CARDIO_NAMES: Record<CardioKind, string> = { treadmill: 'Treadmill', walk: 'Walk', cycle: 'Cycle', 'cross-trainer': 'Cross-trainer' };

export interface CardioEntry {
  id: string;
  date: DayKey;
  sessionId?: string;
  kind: CardioKind;
  minutes?: number;
  km?: number;
  speedKmh?: number;
  inclinePct?: number;
  /** Steps this entry adds to the day (treadmill and walk only), worked out when saved. */
  steps?: number;
  at: number;
  source: 'app' | 'hevy';
}

const pos = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** Any two of time, distance and speed give the third. Values already present are kept. */
type Measures = { minutes?: number; km?: number; speedKmh?: number };
export function fillCardio<T extends Measures>(v: T): T & Measures {
  const { minutes, km, speedKmh } = v;
  const out: T & Measures = { ...v };
  if (pos(minutes) && pos(km) && !pos(speedKmh)) out.speedKmh = round(km / (minutes / 60), 1);
  else if (pos(minutes) && pos(speedKmh) && !pos(km)) out.km = round((speedKmh * minutes) / 60, 2);
  else if (pos(km) && pos(speedKmh) && !pos(minutes)) out.minutes = round((km / speedKmh) * 60, 1);
  return out;
}

/** Whether this kind of cardio is walking on the spot, so its distance counts as steps. */
export const countsAsSteps = (kind: CardioKind) => kind === 'treadmill' || kind === 'walk';

/** Steps for one entry: from its distance with the app's own stride, else from minutes × speed. 0 for cycling. */
export function stepsOfCardio(e: Pick<CardioEntry, 'kind' | 'minutes' | 'km' | 'speedKmh'>): number {
  if (!countsAsSteps(e.kind)) return 0;
  if (pos(e.km)) return stepsFromKm(e.km);
  if (pos(e.minutes) && pos(e.speedKmh)) return stepsFromKm((e.speedKmh * e.minutes) / 60);
  return 0;
}

/** The steps a day's cardio adds. */
export function cardioStepsOn(entries: Pick<CardioEntry, 'date' | 'steps'>[], date: DayKey): number {
  return entries.filter((e) => e.date === date).reduce((n, e) => n + (e.steps ?? 0), 0);
}

/** "30 min · 3.0 km · 6.0 km/h · 2% incline". */
export function cardioText(e: Pick<CardioEntry, 'kind' | 'minutes' | 'km' | 'speedKmh' | 'inclinePct'>): string {
  const bits = [CARDIO_NAMES[e.kind]];
  if (pos(e.minutes)) bits.push(`${round(e.minutes, 1)} min`);
  if (pos(e.km)) bits.push(`${round(e.km, 2)} km`);
  if (pos(e.speedKmh)) bits.push(`${round(e.speedKmh, 1)} km/h`);
  if (pos(e.inclinePct)) bits.push(`${round(e.inclinePct, 1)}% incline`);
  return bits.join(' · ');
}

// ---- The cardio form -----------------------------------------------------------------------------------------

export type CardioField = 'minutes' | 'km' | 'speedKmh';

/** What is typed in the cardio form. `touched` are the (up to two) of time, distance and speed typed last; the third is worked out. */
export interface CardioDraft {
  kind: CardioKind;
  minutes?: number;
  km?: number;
  speedKmh?: number;
  inclinePct?: number;
  touched: CardioField[];
}

export const emptyCardio = (kind: CardioKind = 'treadmill'): CardioDraft => ({ kind, touched: [] });

/** Types a value into time, distance or speed; once two are typed, the third follows. Clearing one lets the other two stand. */
export function editCardio(d: CardioDraft, field: CardioField, value: number | undefined): CardioDraft {
  const typed = pos(value) ? value : undefined;
  const touched = typed === undefined ? d.touched.filter((f) => f !== field) : [...d.touched.filter((f) => f !== field), field].slice(-2);
  const own: Partial<Record<CardioField, number>> = {};
  for (const f of touched) own[f] = f === field ? typed : d[f];
  const filled = touched.length === 2 ? fillCardio(own) : own;
  const out: CardioDraft = { ...d, touched, minutes: undefined, km: undefined, speedKmh: undefined };
  for (const f of ['minutes', 'km', 'speedKmh'] as const) out[f] = filled[f];
  return out;
}

/** A cardio form with nothing worth saving in it is dropped. */
export function cardioFromDraft(d: CardioDraft): Pick<CardioEntry, 'kind' | 'minutes' | 'km' | 'speedKmh' | 'inclinePct'> | undefined {
  if (!pos(d.minutes) && !pos(d.km)) return undefined;
  return { kind: d.kind, ...(pos(d.minutes) ? { minutes: d.minutes } : {}), ...(pos(d.km) ? { km: d.km } : {}), ...(pos(d.speedKmh) ? { speedKmh: d.speedKmh } : {}), ...(pos(d.inclinePct) ? { inclinePct: d.inclinePct } : {}) };
}
