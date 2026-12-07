import { fillFor } from '../master/fills';
import type { FbSave } from '../store/tables';
import type { Person } from '../world/types';
import { shirtNumbers } from './numbers';

/** Shirt numbers on a person's page and on his club's page come from one set of people, so they always agree. */

/** A whole number in a range, from a storymaster's words; anything else is nothing. */
export const wholeIn = (text: string | undefined, lo: number, hi: number): number | undefined => {
  if (text === undefined || !/^\s*\d{1,3}\s*$/.test(text)) return undefined;
  const n = Number(text);
  return n >= lo && n <= hi ? n : undefined;
};

/** The people a club's numbers are worked out from: its players and youth, not retired. `people` is everyone at the club. */
export const numbered = (people: Person[]): Person[] => people.filter((p) => (p.kind === 'player' || p.kind === 'youth') && p.retired === null);

/** The fixed number of each of a club's players. */
export const squadNumbers = (people: Person[]): Map<string, number> => shirtNumbers(numbered(people));

/** His number: the storymaster's when it is 1 to 99, else the fixed one. */
export function shirtNumberOf(save: Pick<FbSave, 'master' | 'lastPlayed'> | undefined, p: Pick<Person, 'id' | 'name'>, numbers: Map<string, number>): number | undefined {
  return (save ? wholeIn(fillFor(save, 'number', p.name)?.value, 1, 99) : undefined) ?? numbers.get(p.id);
}
