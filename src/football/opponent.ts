// An opponent's reach and modifiers from its rating (spec §7.4).
import { STYLES, type AbilityDef, type ClubDef } from './data/load';
import { clamp, type Axis, type AxisValues } from './types';
import { axisAdjust, xiStrength } from './world/strength';
import type { Person } from './world/types';

/**
 * Calibration (Task 1.7; see the ledger rulings). A match is sized by the gap between the club's rating and
 * your night's parity rating. At gap 0 each side converts t of its chances. A positive gap is squared and
 * damped (gap² ÷ C, then G × tanh(· ÷ G); a negative gap, where you are stronger, is damped by Gd instead), widens both landing regions by s per point and adds
 * per × gap × (value ÷ ref) to each of the club's modifiers, never less than floor (11 Nov: every club keeps its
 * character, even against a stronger Brabo). The parity table itself is `PARITY` in engine.ts.
 */
export const CAL = { t: 0.45, s: 0.006, per: 0.03, G: 22, Gd: 45, C: 12, ref: 12, floor: 0.4 };
/** Nominal reach from the rating alone (spec §7.4), shown before a match. */
export const reachFor = (rating: number) => clamp(0.4 + 0.005 * rating, 0.4, 0.92);
/** A club's modifier budget from its rating; a small floor keeps a low-rated club's style (its weights) visible. */
const budget = (rating: number) => Math.max(0.5, (rating - 30) * 0.14);
const DATA_PER = 0.14;
const ATK: Axis[] = ['Pace', 'Power', 'Fuel'];
const DEF: Axis[] = ['Rest', 'Routine', 'Shape'];

export interface Opponent {
  id: string; rating: number;
  /** Nominal reach from the rating alone, for display before a match. */
  reach: number;
  /** The club's own modifiers at its rating, from data or style (display and weights). */
  shrinks: Partial<AxisValues>; presses: Partial<AxisValues>;
  /** Extra points on each modifier (a derby). */
  extra?: number;
  abilities: AbilityDef[]; hidden?: string;
}

export function modsFromStyle(rating: number, style: string): { shrinks: Partial<AxisValues>; presses: Partial<AxisValues> } {
  const s = STYLES[style] ?? STYLES.grit ?? { atk: [1 / 3, 1 / 3, 1 / 3], def: [1 / 3, 1 / 3, 1 / 3], split: 0.5, say: '' };
  const b = budget(rating);
  const shrinks: Partial<AxisValues> = {}, presses: Partial<AxisValues> = {};
  ATK.forEach((a, i) => (shrinks[a] = -b * s.split * s.atk[i]));
  DEF.forEach((a, i) => (presses[a] = -b * (1 - s.split) * s.def[i]));
  return { shrinks, presses };
}

const scale = (m: Partial<AxisValues>, k: number, extra = 0) => {
  const o: Partial<AxisValues> = {};
  for (const [a, d] of Object.entries(m) as [Axis, number][]) if (d) o[a] = d * k - extra;
  return o;
};

export function opponentFor(club: ClubDef, opts: { rating?: number; derby?: boolean; xi?: Person[]; expected?: number } = {}): Opponent {
  const base = opts.rating ?? club.rating ?? 50;
  const hasData = club.rating != null && Object.keys(club.shrinks).length + Object.keys(club.presses).length > 0;
  const src = hasData ? { shrinks: club.shrinks, presses: club.presses } : modsFromStyle(base, club.style);
  const k = hasData && club.rating ? (club.rating > 30 ? budget(base) / ((club.rating - 30) * DATA_PER) : 1) : 1;
  const extra = opts.derby ? 1 : 0;
  const shrinks = scale(src.shrinks, k, extra), presses = scale(src.presses, k, extra);
  let rating = base;
  if (opts.xi?.length) {
    const expected = opts.expected ?? base;
    rating = xiStrength(base, expected, opts.xi);
    const adjustments = axisAdjust(opts.xi, expected);
    // The engine stores modifier penalties as negative numbers and reads their magnitude.
    for (const [mods, deltas] of [[shrinks, adjustments.shrinks], [presses, adjustments.presses]]) {
      for (const [axis, delta] of Object.entries(deltas) as [Axis, number][]) {
        if (delta) mods[axis] = Math.min(0, (mods[axis] ?? 0) - delta);
      }
    }
  }
  return {
    id: club.id, rating, reach: reachFor(rating), extra,
    shrinks, presses,
    abilities: [...club.known, ...(club.hidden ? [club.hidden] : [])],
    hidden: club.hidden?.name,
  };
}
