import type { Person, Position } from '../world/types';

const LINES: Position[] = ['GK', 'DF', 'MF', 'FW'];

/** Compare two ids as text, with the digit runs as numbers: `p:ars:2` before `p:ars:10`. Same answer on every device. */
export function naturalCompare(a: string, b: string): number {
  const x = a.match(/\d+|\D+/g) ?? [];
  const y = b.match(/\d+|\D+/g) ?? [];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] === y[i]) continue;
    const dx = /^\d/.test(x[i]), dy = /^\d/.test(y[i]);
    if (dx && dy) { const d = Number(x[i]) - Number(y[i]); if (d) return d; if (x[i].length !== y[i].length) return x[i].length - y[i].length; continue; }
    return x[i] < y[i] ? -1 : 1;
  }
  return x.length - y.length;
}

/**
 * A fixed shirt number for each of one club's players, from position and id alone. Goalkeepers, defenders, midfielders,
 * forwards, each in natural id order. The first keeper wears 1 and everyone else takes 2 up (a second keeper too).
 * A missing position counts as midfield. The eleven, form and the order of the input change nothing. Nothing is stored:
 * a signing or a sale can move the numbers after it.
 */
export function shirtNumbers(people: Pick<Person, 'id' | 'position'>[]): Map<string, number> {
  const seen = new Set<string>();
  const rows = people.filter((p) => !seen.has(p.id) && !!seen.add(p.id));
  const line = (p: Pick<Person, 'position'>) => LINES.indexOf(p.position ?? 'MF');
  rows.sort((a, b) => line(a) - line(b) || naturalCompare(a.id, b.id));
  const out = new Map<string, number>();
  let next = 2;
  rows.forEach((p, i) => out.set(p.id, i === 0 && line(p) === 0 ? 1 : next++));
  return out;
}
