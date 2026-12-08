import { describe, expect, it } from 'vitest';
import { shirtNumbers } from '../../src/football/look/numbers';
import type { Position } from '../../src/football/world/types';

const club = (spec: Position[], id = 'ars') => spec.map((position, i) => ({ id: `p:${id}:${i + 1}`, position }));
const SQUAD: Position[] = ['FW', 'GK', 'DF', 'MF', 'DF', 'GK', 'MF', 'FW', 'DF', 'MF', 'DF', 'FW', 'MF', 'DF'];

describe('shirtNumbers', () => {
  it('gives the first keeper 1, then everyone else 2 up in GK, DF, MF, FW order', () => {
    const people = club(['FW', 'MF', 'DF', 'GK', 'DF', 'MF', 'GK']);
    const n = shirtNumbers(people);
    // p:ars:4 (GK) 1, p:ars:7 (GK) 2, DFs 3 and 4 (ids 3, 5), MFs 5 and 6 (ids 2, 6), FW 7.
    expect([...n.entries()].sort((a, b) => a[1] - b[1])).toEqual([
      ['p:ars:4', 1], ['p:ars:7', 2], ['p:ars:3', 3], ['p:ars:5', 4], ['p:ars:2', 5], ['p:ars:6', 6], ['p:ars:1', 7],
    ]);
  });

  it('orders ids naturally: 2 before 10', () => {
    const people = [10, 9, 2, 1].map((k) => ({ id: `p:ars:${k}`, position: 'DF' as Position }));
    const n = shirtNumbers(people);
    expect(['p:ars:1', 'p:ars:2', 'p:ars:9', 'p:ars:10'].map((id) => n.get(id))).toEqual([2, 3, 4, 5]);
  });

  it('does not depend on the order the people arrive in', () => {
    const people = club(SQUAD);
    const want = [...shirtNumbers(people)].sort();
    expect([...shirtNumbers([...people].reverse())].sort()).toEqual(want);
    const shuffled = people.map((p, i) => [(i * 7) % people.length, p] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    expect([...shirtNumbers(shuffled)].sort()).toEqual(want);
  });

  it('uses nothing but id and position, so the eleven and form cannot matter', () => {
    const people = club(SQUAD);
    const noisy = people.map((p, i) => ({ ...p, form: [i, 9], rating: i, xi: i % 2 === 0 }));
    expect([...shirtNumbers(noisy)]).toEqual([...shirtNumbers(people)]);
  });

  it('numbers everyone once: 1, then 2 up, a second keeper included', () => {
    const n = shirtNumbers(club(SQUAD));
    expect(n.size).toBe(SQUAD.length);
    expect([...n.values()].sort((a, b) => a - b)).toEqual(Array.from({ length: SQUAD.length }, (_, i) => i + 1));
    const keepers = club(SQUAD).filter((p) => p.position === 'GK').map((p) => n.get(p.id));
    expect(keepers).toEqual([1, 2]);
    expect(Math.min(...[...n.values()])).toBe(1);
  });

  it('a club with no keeper starts at 2, with 1 left free; an empty club is an empty map', () => {
    expect([...shirtNumbers(club(['DF', 'MF'])).values()]).toEqual([2, 3]);
    expect(shirtNumbers([]).size).toBe(0);
  });

  it('a missing position is a midfielder; a repeated id is numbered once', () => {
    const n = shirtNumbers([{ id: 'p:x:1', position: undefined }, { id: 'p:x:2', position: 'FW' }, { id: 'p:x:2', position: 'FW' }, { id: 'p:x:3', position: 'DF' }]);
    expect(n.get('p:x:3')).toBe(2);
    expect(n.get('p:x:1')).toBe(3);
    expect(n.get('p:x:2')).toBe(4);
    expect(n.size).toBe(3);
  });

  it('a signing or a sale may move numbers, and only the ones after it', () => {
    const people = club(SQUAD);
    const before = shirtNumbers(people);
    const after = shirtNumbers([...people, { id: 'p:ars:99', position: 'FW' }]);
    for (const p of people) expect(after.get(p.id)).toBe(before.get(p.id));
    expect(after.get('p:ars:99')).toBe(SQUAD.length + 1);
  });
});
