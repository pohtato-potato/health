import type { DayKey } from '../domain/dates';

/**
 * A training session saved for a past date (a past-workout log, a Hevy import) can change what that day was worth.
 * Other code listens here (Football replays a match played on the day's old data); by default nothing happens.
 */
export type LateSessionListener = (date: DayKey) => void | Promise<void>;

const listeners: LateSessionListener[] = [];

/** Registers a listener. Returns a function that removes it. */
export function onLateSession(fn: LateSessionListener): () => void {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

/** Runs every listener for a date, one after another. One that throws is logged and never stops the rest or the save. */
export async function afterLateSession(date: DayKey): Promise<void> {
  for (const fn of [...listeners]) {
    try {
      await fn(date);
    } catch (e) {
      console.error('late session', e);
    }
  }
}
