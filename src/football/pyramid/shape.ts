// Eight divisions of twelve and their club development stages.
import { type Tier } from '../types';

export type WorldVersion = 1 | 2;
/** The active simulation version, including for restored saves. */
export const worldOf = (_save?: { world?: WorldVersion } | null): 2 => 2;

/**
 * A division number: 1 is the top. The league runs from 1 to 8. Stored in the same
 * places the tier always was (`tierOf`, `FbClub.tier`), so old code keeps reading it; anything keyed to six tiers goes
 * through `stageOf` first.
 */
export type Division = number;

export interface DivisionDef { no: Division; name: string; band: [number, number] }
/** World 2's pyramid (spec §5, bands rebalanced 14 Nov after the placing simulation; decision 2a for the names). */
export const PYRAMID: DivisionDef[] = [
  { no: 1, name: 'The Crown League', band: [99, 104] },
  { no: 2, name: 'Division Two', band: [94, 99] },
  { no: 3, name: 'Division Three', band: [88, 93] },
  { no: 4, name: 'Division Four', band: [83, 88] },
  { no: 5, name: 'Division Five', band: [77, 82] },
  { no: 6, name: 'Division Six', band: [72, 77] },
  { no: 7, name: 'Division Seven', band: [67, 72] },
  { no: 8, name: 'Division Eight', band: [62, 67] },
];
/**
 * Season money in world 2 (owner, 15 Nov, choice b): a season is 28 days, not 42, so everything paid once a season is
 * scaled by two thirds and the money per real day stays what it was.
 */
export const SEASON_MONEY_2 = 2 / 3;
export const seasonMoneyScale = (_save?: { world?: WorldVersion } | null) => SEASON_MONEY_2;
/** Clubs in a world-2 division. */
export const DIVISION_SIZE = 12;
/** The outside pool's place in a `tierOf` map or on an `FbClub`: one below the last division. Never a league. */
export const POOL = PYRAMID.length + 1;

export interface WorldShape {
  world: WorldVersion;
  /** Divisions, top first. Typed as Tier for the old code that indexes by it; in world 2 they run past 6. */
  divisions: Tier[];
  size: number;
  name: (d: Division) => string;
  band: (d: Division) => [number, number];
}
const W2: WorldShape = {
  world: 2, divisions: PYRAMID.map((p) => p.no as Tier), size: DIVISION_SIZE,
  name: (d) => PYRAMID[d - 1]?.name ?? 'The clubs abroad', band: (d) => PYRAMID[d - 1]?.band ?? [0, PYRAMID[PYRAMID.length - 1].band[0]],
};
export const shapeOf = (_save?: { world?: WorldVersion } | null): WorldShape => W2;
export const lastDivision = (x: { world?: WorldVersion } | undefined | null) => shapeOf(x).divisions.length;

/**
 * Spec §9: one mapping from a world-2 division to the old six tiers ("stages"), so kit slots, the ground, crest steps,
 * income, sponsors, loan fees, the tree and cup-run levels keep their six-step tables.
 */
const STAGE: Record<number, Tier> = { 1: 1, 2: 2, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 6 };
export const stageOf = (d: Division): Tier => STAGE[d] ?? 6;
/** The club development stage for a division. */
export const stageIn = (_save: { world?: WorldVersion } | undefined | null, d: Division): Tier => stageOf(d);

/** The division a rating falls in (world 2): the highest whose band starts at or below it; below the bottom, Eight. */
export function divisionForRating(rating: number): Division {
  for (const p of PYRAMID) if (rating >= p.band[0]) return p.no;
  return PYRAMID[PYRAMID.length - 1].no;
}
/** A club kept inside its division's band (spec §7: "clipped to the band's edge while it stays in that division"). */
export function clipToBand(rating: number, d: Division): number {
  const p = PYRAMID[d - 1];
  if (!p) return rating;
  return Math.max(p.band[0], Math.min(p.band[1], rating));
}
