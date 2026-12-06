import { peopleSnapshot } from '../data/people';
import { WORLD } from '../data/world';
import { clamp, type Axis, type AxisValues } from '../types';
import type { Person, Position } from './types';

/** The midpoint for a league division. Clubs outside the pyramid use their own rating. */
export function bandExpected(tier: number): number {
  const [low, high] = WORLD.bands[tier];
  return (low + high) / 2;
}

// The club-rating -> player-rating line the snapshot was built on (fitted from the EA FC 27 file, owner round 19).
// Without one: the band-and-role fallback's line, 60 at a club rating of 47.5, rising 0.38 a point.
const LINE = peopleSnapshot.scale ?? { a: 60 - 47.5 * 0.38, b: 0.38 };

/** What an XI's average player rating should be for a club of this (club-scale) rating. */
export function playerExpected(clubRating: number, line: { a: number; b: number } = LINE): number {
  return line.a + line.b * clubRating;
}

export function xiStrength(rating: number, expected: number, xi: Person[]): number {
  if (!xi.length) return rating;
  const mean = xi.reduce((sum, p) => sum + p.rating, 0) / xi.length;
  return rating + clamp(mean - expected, -6, 6);
}

const POSITION_AXES: Record<Position, Axis[]> = {
  FW: ['Pace', 'Power'], MF: ['Fuel', 'Routine'], DF: ['Rest', 'Shape'], GK: ['Shape'],
};
const ATTACK_AXES = new Set<Axis>(['Pace', 'Power', 'Fuel']);

export function axisAdjust(xi: Person[], expected: number): { shrinks: Partial<AxisValues>; presses: Partial<AxisValues> } {
  const totals = new Map<Axis, { sum: number; count: number }>();
  for (const p of xi) {
    for (const axis of POSITION_AXES[p.position ?? 'MF']) {
      const total = totals.get(axis) ?? { sum: 0, count: 0 };
      total.sum += p.rating;
      total.count++;
      totals.set(axis, total);
    }
  }
  const shrinks: Partial<AxisValues> = {}, presses: Partial<AxisValues> = {};
  for (const [axis, { sum, count }] of totals) {
    const mods = ATTACK_AXES.has(axis) ? shrinks : presses;
    mods[axis] = clamp((sum / count - expected) / 4, -2, 2);
  }
  return { shrinks, presses };
}
