// Record marks for a workout saved after the fact (Hevy, the past-workout log): the same marks the live runner writes,
// worked out against what was logged before the session. Without them an imported record never counts for anything
// that reads `mark` (Brabo's Power, rule 2).
import { markFor } from './marks';
import { lastTime } from './progression';
import type { Mark, SetEntry } from './types';

const assisted = (s: Pick<SetEntry, 'loadUnit'>) => Boolean(s.loadUnit?.startsWith('assist'));

/**
 * The mark of each new set, in the order given. `before` is everything logged before the session (other sessions only);
 * a set also has to beat the earlier sets of the same session. Skipped sets and drop sets neither earn a mark nor set a bar.
 */
export function marksForImported(sets: SetEntry[], before: SetEntry[]): (Mark | undefined)[] {
  const marks: (Mark | undefined)[] = [];
  const mine: SetEntry[] = [];
  for (const s of sets) {
    const same = (x: SetEntry) => x.exerciseId === s.exerciseId && !x.skipped && !x.drop;
    const history = before.filter(same).sort((a, b) => a.at - b.at);
    const last = lastTime(history)?.sets ?? [];
    marks.push(s.skipped || s.drop ? undefined : markFor(s, [...history, ...mine.filter(same)], last, 1, { clean: true, lowerIsHarder: assisted(s) }));
    mine.push(s);
  }
  return marks;
}
