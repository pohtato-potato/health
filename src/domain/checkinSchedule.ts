import { addDays, dayKey, type DayKey } from './dates';

/** The check-in comes round every four weeks. */
export const CHECKIN_EVERY_DAYS = 28;
/** With none yet, the first is due this many days after the app was started. */
const FIRST_CHECKIN_AFTER = 3;

/**
 * The one check-in rule: due 28 days after the last check-in's date, or 3 days after the app was started when there
 * is none yet. It stays due until a new check-in is saved. (`settings.checkInDay` is ignored.)
 */
export function checkInDueDate(lastCheckIn: DayKey | undefined, createdAt: number): DayKey {
  return lastCheckIn ? addDays(lastCheckIn, CHECKIN_EVERY_DAYS) : addDays(dayKey(new Date(createdAt)), FIRST_CHECKIN_AFTER);
}

export function checkInDue(today: DayKey, lastCheckIn: DayKey | undefined, createdAt: number): boolean {
  return today >= checkInDueDate(lastCheckIn, createdAt);
}
