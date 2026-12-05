import type { DayKey } from '../../domain/dates';
import { STAFF } from '../content/staff';
import { hashSeed } from '../rng';
import type { FbNews } from '../store/tables';

export interface StaffEvent {
  staff: string;
  weight: number;
  vars: Record<string, string>;
}

/** The strongest story wins. Walking the staff list first keeps ties in hiring catalogue order. */
export function staffLineFor(events: StaffEvent[], date: DayKey): FbNews | undefined {
  let best: { event: StaffEvent; lines: string[] } | undefined;
  for (const { id, lines } of STAFF) {
    if (!lines?.length) continue;
    for (const event of events) {
      if (event.staff === id && (!best || event.weight > best.event.weight)) best = { event, lines };
    }
  }
  if (!best) return undefined;
  const { event, lines } = best;
  const text = lines[hashSeed(date, event.staff) % lines.length].replace(/\{(\w+)\}/g, (_, key) => event.vars[key] ?? '');
  return { id: `${date}:staff:${event.staff}`, date, kind: 'club', text };
}
