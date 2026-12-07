import { describe, expect, it } from 'vitest';
import { lineup } from '../../src/football/look/lineup';
import type { Position } from '../../src/football/world/types';

const xi = (shape: Position[]) => shape.map((position, i) => ({ id: `p${i}`, position }));
const rep = (p: Position, n: number) => Array<Position>(n).fill(p);
const four442 = [...rep('GK', 1), ...rep('DF', 4), ...rep('MF', 4), ...rep('FW', 2)];

describe('lineup', () => {
  it('puts each line at its depth with its players spread evenly across 68', () => {
    const out = lineup(xi(four442));
    const line = (p: Position) => out.filter((_, i) => four442[i] === p);
    expect(line('GK')).toEqual([{ id: 'p0', x: 34, y: 94 }]);
    expect(line('DF').map((q) => q.y)).toEqual([74, 74, 74, 74]);
    expect(line('DF').map((q) => q.x)).toEqual([13.6, 27.2, 40.8, 54.4]);
    expect(line('MF').map((q) => q.y)).toEqual([46, 46, 46, 46]);
    expect(line('FW').map((q) => [q.x, q.y])).toEqual([[68 / 3, 20], [136 / 3, 20]]);
  });

  it('keeps every id once, in the order given', () => {
    const people = xi([...rep('FW', 2), ...rep('GK', 1), ...rep('DF', 3), ...rep('MF', 5)]);
    expect(lineup(people).map((p) => p.id)).toEqual(people.map((p) => p.id));
  });

  it('counts no position as a midfielder', () => {
    const out = lineup([{ id: 'a', position: undefined }, { id: 'b', position: 'MF' }]);
    expect(out.map((p) => [p.x, p.y])).toEqual([[68 / 3, 46], [136 / 3, 46]]);
  });

  it('splits a line of more than five into two rows 12 apart, upfield row first', () => {
    const six = lineup(xi(rep('DF', 6)));
    const ys = [...new Set(six.map((p) => p.y))].sort((a, b) => a - b);
    expect(ys).toHaveLength(2);
    expect(ys[1] - ys[0]).toBe(12);
    expect((ys[0] + ys[1]) / 2).toBe(74);
    expect(six.filter((p) => p.y === ys[0]).map((p) => p.x)).toEqual([17, 34, 51]);
    const seven = lineup(xi(rep('MF', 7)));
    expect(seven.filter((p) => p.y === 40)).toHaveLength(4);
    expect(seven.filter((p) => p.y === 52)).toHaveLength(3);
  });

  it('five in a line stay in one row', () => {
    expect(new Set(lineup(xi(rep('MF', 5))).map((p) => p.y)).size).toBe(1);
  });

  it('never throws, from none to eleven, whatever the shape', () => {
    const P: Position[] = ['GK', 'DF', 'MF', 'FW'];
    for (let n = 0; n <= 11; n++) {
      for (let seed = 0; seed < 40; seed++) {
        const shape = Array.from({ length: n }, (_, i) => P[(seed * 7 + i * (seed % 5 + 1) + (i * i) % 3) % 4]);
        const out = lineup(xi(shape));
        expect(out).toHaveLength(n);
        for (const p of out) {
          expect(p.x).toBeGreaterThan(0);
          expect(p.x).toBeLessThan(68);
          expect(Number.isFinite(p.y)).toBe(true);
        }
      }
    }
    expect(lineup([])).toEqual([]);
    expect(() => lineup(xi(rep('GK', 11)))).not.toThrow();
  });
});
