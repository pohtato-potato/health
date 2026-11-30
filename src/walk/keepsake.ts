import { daysBetween, type DayKey } from '../domain/dates';
import { hash } from './people';

export interface Pieces {
  total: number;
  open: ReadonlySet<number>;
  whole: boolean;
}

/** A fixed scattered order of 0..n-1, seeded by n so it never changes. */
function scattered(n: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(hash(`keepsake:${n}:${i}`) * (i + 1)) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** One piece per day from the start to the reveal day; each logged day opens one, in the scattered order. */
export function keepsakePieces(start: DayKey, reveal: DayKey | undefined, loggedDays: readonly DayKey[], today: DayKey): Pieces {
  if (!reveal) return { total: 0, open: new Set(), whole: false };
  const total = Math.max(1, daysBetween(start, reveal) + 1);
  const logged = new Set(loggedDays.filter((d) => d >= start && d <= reveal)).size;
  const open = new Set(scattered(total).slice(0, Math.min(logged, total)));
  return { total, open, whole: today >= reveal };
}
