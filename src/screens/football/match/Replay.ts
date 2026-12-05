// What the live match screens still share from the old replay: the shockwave and takeover kinds, and a retaken
// chance's first landing. The replay timeline itself is gone: every match is watched live (matchday, part 1).
import type { ChanceEvent } from '../../../football/types';

export const WAVES = ['rings', 'hex', 'net', 'rays', 'shards'] as const;
export type Wave = (typeof WAVES)[number];
export type Takeover = 'screamer' | 'big';

/** A retaken chance's first try: the engine stores only the final result, so work back from what retook it. */
export function firstLandingOk(c: ChanceEvent): boolean {
  if (!c.retake) return c.ok;
  if (c.retake.why === 'Second wind') return false;
  if (c.retake.why === 'Scrappy' || c.retake.why === 'Rekordmeister') return true;
  return !c.ok;
}
