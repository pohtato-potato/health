import type { Result } from '../types';
import type { Person, Position } from '../world/types';

/** Pure helpers for a club's page (board 12). */

export interface Line { title: string; position: Position; people: Person[] }
const LINES: [string, Position][] = [['Attack', 'FW'], ['Midfield', 'MF'], ['Defence', 'DF'], ['Goal', 'GK']];

const byRating = (a: Person, b: Person) => b.rating - a.rating || b.season.goals - a.season.goals || a.name.localeCompare(b.name);

/** The squad by line, best first in each; no position counts as midfield; an empty line is left out. */
export function linesOf(squad: Person[]): Line[] {
  return LINES.map(([title, position]) => ({ title, position, people: squad.filter((p) => (p.position ?? 'MF') === position).sort(byRating) }))
    .filter((l) => l.people.length > 0);
}

/** The one to watch: highest rating, then goals, then name. */
export const starOf = (people: Person[]): Person | undefined => [...people].sort(byRating)[0];

/** The newest three results, oldest first. */
export const lastThree = (form: Result[]): Result[] => form.slice(-3);
