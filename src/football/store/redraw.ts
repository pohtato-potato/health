// Place Brabo and seed the pyramid for new clubs and restored backups.
import { addDays, type DayKey } from '../../domain/dates';
import { rememberClubs } from '../data/load';
import { WORLD_CLUBS } from '../data/world';
import { rollOldSelves2 } from '../pyramid/oldSelves';
import { POOL, PYRAMID } from '../pyramid/shape';
import { realSeeds, seedWorld2 } from '../pyramid/world';
import type { Tier } from '../types';
import { loadHealth } from './gather';
import { braboPlacing, monthsFromHealth2 } from './play';
import { OWN } from './season';
import type { FbClub } from './tables';

/** Brabo's open place in LG-2's draft: placing simulates every division with Brabo out of it. */
const DRAFT_DIVISION = 3;
/** Place Brabo against the draft divisions using the 28 days before `on`. */
export async function placeBrabo(on: DayKey, own: { id: string; style: FbClub['style']; rating: number }) {
  const h = await loadHealth();
  const seeds = realSeeds(WORLD_CLUBS);
  const olds = rollOldSelves2([], monthsFromHealth2(h, on), []).joined;
  const draft = seedWorld2(seeds, own, DRAFT_DIVISION, olds).filter((c) => !c.pool && !c.folded && c.id !== OWN);
  const divisions = Object.fromEntries(PYRAMID.map((p) => [p.no, draft.filter((c) => c.tier === p.no).map((c) => ({ id: c.id, rating: c.rating, style: c.style }))]));
  const placing = await braboPlacing(addDays(on, -1), divisions);
  const { division } = placing;
  const clubs = seedWorld2(seeds, own, division, olds) as FbClub[];
  rememberClubs(clubs);
  return { division, clubs, olds, placing };
}

/** The pool's tier, for screens that read where a club sits. */
export const isPool = (c: Pick<FbClub, 'tier' | 'pool'>) => Boolean(c.pool) || c.tier === (POOL as Tier);
