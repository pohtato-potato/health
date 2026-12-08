import { describe, expect, it } from 'vitest';
import { elevenOf, FORMATIONS, type SquadMember } from '../../src/football/players/eleven';
import { pitchSpots, SPOT_Y } from '../../src/football/players/pitchSpots';
import { AXES } from '../../src/football/types';
import type { Unit, XiPlace } from '../../src/football/players/types';

const members = (per = 4): SquadMember[] => AXES.flatMap((u) => Array.from({ length: per }, (_, i) => ({ id: `${u}${i}`, unit: u as Unit, name: `${u} ${i}`, rating: 70 - i })));
const xi = (f: keyof typeof FORMATIONS, per = 4) => elevenOf(members(per), f);

/** No two tokens in a line touch, none leaves the pitch, and lines are far enough apart for a two-line name. */
function check(places: XiPlace[]) {
  const s = pitchSpots(places);
  expect(s).toHaveLength(places.length);
  const rows = new Map<number, typeof s>();
  s.forEach((p) => rows.set(p.y, [...(rows.get(p.y) ?? []), p]));
  for (const row of rows.values()) {
    const sorted = [...row].sort((a, b) => a.x - b.x);
    sorted.forEach((p, i) => {
      expect(p.x - p.w / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w / 2).toBeLessThanOrEqual(100);
      if (i) expect(p.x - p.w / 2).toBeGreaterThanOrEqual(sorted[i - 1].x + sorted[i - 1].w / 2 - 1e-9);
    });
  }
  const ys = [...rows.keys()].sort((a, b) => a - b);
  ys.forEach((y, i) => { if (i) expect(y - ys[i - 1]).toBeGreaterThanOrEqual(24); });
  expect(ys[0]).toBeGreaterThanOrEqual(12);
  expect(ys[ys.length - 1]).toBeLessThanOrEqual(88);
  return s;
}

describe('the eleven on the club pitch', () => {
  it.each(Object.keys(FORMATIONS) as (keyof typeof FORMATIONS)[])('%s: nobody overlaps or is clipped', (f) => { check(xi(f)); });
  it('4-2-3-1: the top line is spread by the people in it, in slot order', () => {
    const places = xi('4-2-3-1');
    const s = check(places);
    const top = places.map((p, i) => ({ p, s: s[i] })).filter((o) => o.s.y === SPOT_Y.FW).sort((a, b) => a.s.x - b.s.x);
    expect(top).toHaveLength(4);
    expect(new Set(top.map((o) => o.s.x)).size).toBe(4);
    expect(top.map((o) => o.p.unit)).toEqual(['Pace', 'Power', 'Power', 'Pace']);
  });
  it('4-3-3 keeps a single striker between his wingers', () => {
    const places = xi('4-3-3');
    const s = pitchSpots(places);
    const top = places.map((p, i) => ({ p, x: s[i].x, y: s[i].y })).filter((o) => o.y === SPOT_Y.FW).sort((a, b) => a.x - b.x);
    expect(top.map((o) => o.p.unit)).toEqual(['Pace', 'Power', 'Pace']);
  });
  it('odd shapes: two up front in a one-striker shape, five in a line, no keeper, under eleven, none', () => {
    const base = xi('4-3-3');
    check([...base, { ...base[base.length - 1], player: 'extra' }]);
    check(base.filter((p) => !(p.unit === 'Rest' && p.place === 'Keeper')));
    check(base.slice(0, 7));
    check(base.slice(0, 1));
    expect(pitchSpots([])).toEqual([]);
    const five: XiPlace[] = Array.from({ length: 5 }, (_, i) => ({ player: `f${i}`, unit: 'Pace', place: 'Left wing', name: `Winger ${i}`, rating: 70 }));
    const s = check(five);
    expect(s.map((p) => p.x).sort((a, b) => a - b)).toEqual([10, 30, 50, 70, 90]);
    expect(s.find((_, i) => i === 0)!.x).toBe(10); expect(s[1].x).toBe(90);
    expect(s[0].w).toBe(20);
  });
});
