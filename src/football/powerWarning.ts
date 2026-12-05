// The 10 pm line (football revamp part 1, section 4): a day with no session while the week's target isn't met.
import type { TrainingSession } from '../domain/types';

export const POWER_WARNING = 'Power has nothing logged today.';
/** `now` is passed in, never read here. After 22:00 local, nothing logged today and `weekDone < perWeek`: the line. */
export function powerWarning(now: Date, today: TrainingSession[], weekDone: number, perWeek: number): string | undefined {
  if (now.getHours() < 22) return undefined;
  if (today.some((s) => s.status === 'done') || weekDone >= perWeek) return undefined;
  return POWER_WARNING;
}
