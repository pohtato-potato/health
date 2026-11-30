import { useSettings, useToday, useAllDays, useEntries } from '../db/hooks';
import { dayRings } from './derived';

/** Today's rings closed, from the same rule Today uses (`dayRings`). Undefined while loading. */
export function useRingsToday(): { closed: number; of: 3 | 4 } | undefined {
  const settings = useSettings();
  const today = useToday();
  const days = useAllDays();
  const entries = useEntries(today);
  if (!settings || !days || !entries) return undefined;
  const { rings } = dayRings(settings, today, days.find((d) => d.date === today), entries);
  return { closed: rings.closed, of: rings.of };
}
