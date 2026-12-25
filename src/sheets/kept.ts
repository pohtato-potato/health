// Things half-entered on a log page, kept on the phone so leaving the page loses nothing. It isn't saved data:
// nothing reads it but the page it came from, and only until the day is over.
import type { DayKey } from '../domain/dates';

const key = (page: string) => `health.kept:${page}`;

/** What was left on the page earlier today. `asked` is a day the page was opened for: another day's things don't belong on it. */
export function loadKept<T extends { date: DayKey }>(page: string, today: DayKey, asked?: string | null): T | undefined {
  try {
    const k = JSON.parse(localStorage.getItem(key(page)) ?? 'null') as { on: DayKey; value: T } | null;
    return k?.value && k.on === today && (!asked || asked === k.value.date) ? k.value : undefined;
  } catch {
    return undefined;
  }
}

/** Keeps it, or drops it when there is nothing to keep. */
export function keep(page: string, today: DayKey, value?: { date: DayKey; [k: string]: unknown }): void {
  try {
    if (value) localStorage.setItem(key(page), JSON.stringify({ on: today, value }));
    else localStorage.removeItem(key(page));
  } catch (e) {
    console.error('kept', e);
  }
}
