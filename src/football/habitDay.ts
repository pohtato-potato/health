// Part 2b's habit-day reads, on part 2a's shared scale: a day's score is `deskDayScore` (store/desk.ts, used by the
// scouts) and a good week is `hasGoodWeek` (market/talks.ts, used by sponsor talks). One scale for every system.
import { addDays, type DayKey } from '../domain/dates';
import { dieFromScore } from './desk/dice';
import { hasGoodWeek } from './market/talks';
import { deskDayScore } from './store/desk';
import { nightFor, type Health } from './store/gather';
import type { FbSave } from './store/tables';
import type { Axis } from './types';

/** A strong habit day: the day's score makes a die of 5 or 6, as 2a's scouts count it. */
export function strongDay(save: FbSave, h: Health, date: DayKey): boolean {
  const score = deskDayScore(save, h, date);
  return score !== undefined && dieFromScore(score) >= 5;
}

/**
 * A good week for one unit, on 2a's rule (5 or more of 7 days at die 4+), over the seven days ending `date`.
 * A day the unit wasn't logged counts as not kept.
 */
export function goodWeek(h: Health, date: DayKey, axis: Axis): boolean {
  return hasGoodWeek(addDays(date, 1), (day) => {
    if (!h.days.has(day)) return undefined;
    const { values, flags } = nightFor(h, day);
    return flags[axis] ? undefined : values[axis];
  });
}
