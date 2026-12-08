import { PLACES_433 } from './eleven';
import type { Unit, XiPlace } from './types';

/** The four lines of the club pitch and where each stands (percent of the pitch's height, own goal at the bottom). */
export type SpotLine = 'GK' | 'DF' | 'MF' | 'FW';
export const SPOT_Y: Record<SpotLine, number> = { FW: 13, MF: 39, DF: 64, GK: 88 };

/** Which line each of a unit's places belongs to, in the unit's slot order; a place past the list takes the last. */
const LINE_OF: Record<Unit, SpotLine[]> = {
  Rest: ['GK', 'DF'], Shape: ['DF', 'DF'], Routine: ['DF', 'MF'], Fuel: ['MF', 'MF'], Pace: ['FW', 'FW'], Power: ['FW', 'FW'],
};

export interface Spot { x: number; y: number; /** Width of the token, percent of the pitch. */ w: number }

/**
 * Where each of the eleven stands, in the order given. A line of n people sits evenly across the pitch, each in his own
 * 100 / n of it, so no two names meet and none reaches the edge; the token is as wide as that share, at most 25%. People
 * in a line stand left to right by the x of their place (a place the formation has no spot for stands in the middle).
 * Any number works, from none up.
 */
export function pitchSpots(xi: Pick<XiPlace, 'unit'>[]): Spot[] {
  const used: Partial<Record<Unit, number>> = {};
  const rows = new Map<SpotLine, { i: number; sort: number }[]>();
  xi.forEach((p, i) => {
    const k = used[p.unit] = (used[p.unit] ?? -1) + 1;
    const lines = LINE_OF[p.unit];
    const line = lines[Math.min(k, lines.length - 1)];
    rows.set(line, [...(rows.get(line) ?? []), { i, sort: PLACES_433[p.unit][k]?.x ?? 50 }]);
  });
  const out: Spot[] = Array(xi.length);
  for (const [line, row] of rows) {
    const n = row.length;
    [...row].sort((a, b) => a.sort - b.sort || a.i - b.i).forEach((r, j) => { out[r.i] = { x: (100 * (j + 0.5)) / n, y: SPOT_Y[line], w: Math.min(25, 100 / n) }; });
  }
  return out;
}
