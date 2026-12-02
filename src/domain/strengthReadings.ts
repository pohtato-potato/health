import type { DayKey } from './dates';
import { fmtDayMonth } from './format';
import type { Measurement } from './types';

/** The check-in's extra readings: both arms and the strength retest (dead hang, chin-ups). All optional. */
export type ReadingKey = 'armL' | 'armR' | 'hangSeconds' | 'chinUps';

export const STRENGTH_READINGS: { key: ReadingKey; label: string; unit: string }[] = [
  { key: 'armL', label: 'Arm, left', unit: 'in' },
  { key: 'armR', label: 'Arm, right', unit: 'in' },
  { key: 'hangSeconds', label: 'Dead hang', unit: 's' },
  { key: 'chinUps', label: 'Chin-ups', unit: '' },
];

interface Point { value: number; date: DayKey }
export interface ReadingChange extends Point { prev?: Point; delta?: number }

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The latest value of one reading and its change since the reading before it. Measurements without the field are skipped. */
export function latestWithChange(measurements: Pick<Measurement, 'date' | 'at' | ReadingKey>[], key: ReadingKey): ReadingChange | undefined {
  const have = measurements.filter((m) => m[key] !== undefined).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
  const last = have[have.length - 1];
  if (!last) return undefined;
  const now: Point = { value: last[key]!, date: last.date };
  const before = have[have.length - 2];
  if (!before) return now;
  return { ...now, prev: { value: before[key]!, date: before.date }, delta: round1(now.value - before[key]!) };
}

/** "+0.5 in", "−2 s", "no change". */
export function fmtChange(delta: number, unit: string): string {
  if (delta === 0) return 'no change';
  return `${delta > 0 ? '+' : '−'}${Math.abs(delta)}${unit ? ` ${unit}` : ''}`;
}

/** The rows Shape shows: each reading that exists, its latest value and the change since the previous reading. */
export function checkInRows(measurements: Pick<Measurement, 'date' | 'at' | ReadingKey>[]): { key: ReadingKey; label: string; value: string; change: string }[] {
  return STRENGTH_READINGS.flatMap((r) => {
    const l = latestWithChange(measurements, r.key);
    if (!l) return [];
    return [{
      key: r.key,
      label: r.label,
      value: `${l.value}${r.unit ? ` ${r.unit}` : ''}`,
      change: l.prev && l.delta !== undefined ? `${fmtChange(l.delta, r.unit)} since ${fmtDayMonth(l.prev.date)}` : 'first reading',
    }];
  });
}
