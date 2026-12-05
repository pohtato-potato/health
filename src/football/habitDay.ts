import { addDays, type DayKey } from '../domain/dates';
import { dieFromScore } from './desk/dice';
import { nightFor, type Health } from './store/gather';
import { AXES, type Axis } from './types';

export const GOOD_WEEK = { days: 7, need: 5, score: 4 } as const;

export function dayScore(h: Health, date: DayKey): number | undefined {
  if (!h.days.has(date)) return undefined;
  const { values, flags } = nightFor(h, date);
  const axes = AXES.filter((axis) => !flags[axis]);
  if (!axes.length) return undefined;
  return axes.reduce((sum, axis) => sum + values[axis], 0) / axes.length;
}

export function strongDay(h: Health, date: DayKey): boolean {
  const score = dayScore(h, date);
  return score !== undefined && dieFromScore(score) >= 5;
}

export function goodWeek(h: Health, date: DayKey, axis?: Axis): boolean {
  let good = 0;
  for (let i = 0; i < GOOD_WEEK.days; i++) {
    const day = addDays(date, -i);
    if (!h.days.has(day)) continue;
    let score: number | undefined;
    if (axis) {
      const { values, flags } = nightFor(h, day);
      if (!flags[axis]) score = values[axis];
    } else {
      score = dayScore(h, day);
    }
    if (score !== undefined && dieFromScore(score) >= GOOD_WEEK.score && ++good >= GOOD_WEEK.need) return true;
  }
  return false;
}
