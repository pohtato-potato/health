// Football revamp part 1, section 1: what a night needs finished before it can go on, and how a waiting match is brought
// up to date at kick-off. Every Brabo match waits; the assistant finishes one only when a later fixture depends on its
// result (Brabo's next tie in the same cup or continental run, a play-off, the end of the league or of the season).
import type { DayKey } from '../../domain/dates';
import { seasonLength, type DayPlan } from '../calendar';
import { worldOf } from '../pyramid/shape';
import type { Mod } from '../types';
import { AXES } from '../types';
import { nudgesFor, type Nudge } from '../rotation/night';
import { dressingRoom } from '../squadCare';
import { nightOptsFor } from './players';
import { rotationOf } from './tree';
import type { PausedMatch } from './tables';
import { waitingOf } from './waiting';
import type { World } from './play';

/** The tag on the mods a refresh adds, so a second refresh replaces them instead of stacking. */
export const SINCE_4AM = 'since 4 am';

/**
 * The ids of the waiting matches (oldest first) whose result tonight's setup needs: Brabo's next tie in the same cup,
 * a continental night after an earlier one, a play-off (it needs the finished tables), and the last night of the
 * season. A league match is never needed on its own: other nights and other competitions go on without it.
 */
export function needsFinished(w: Pick<World, 'save' | 'season'>, date: DayKey, plan: DayPlan): string[] {
  const before = waitingOf(w.save).filter((p) => p.date < date && p.season === w.season.id);
  if (!before.length) return [];
  const playoff = plan.kind === 'finals1' || plan.kind === 'finals2';
  const last = w.save.day >= seasonLength(worldOf(w.season));
  const bigcup = Boolean(plan.cup) || plan.kind === 'bigcup' || plan.kind === 'finals1';
  const tiercup = plan.kind === 'tiercup' || plan.kind === 'finals2';
  return before.filter((p) => {
    if (playoff || last) return true; // a play-off sets up from the final tables; the season end needs every result
    const c = p.prep.comp;
    return (c === 'continental' && Boolean(plan.cont)) || (c === 'bigcup' && bigcup) || (c === 'tiercup' && tiercup);
  }).map((p) => p.id);
}

const feel = (ns: readonly Nudge[]) => ns.filter((x) => x.why === 'chemistry' || x.why.startsWith('morale'));
const DR = 'Dressing room responds';

/**
 * The input a waiting match plays with when it is finished (or when Tonight shows its chance): the habit part (`values`,
 * `flags`, the whole night as set at 4 am) stays frozen, and what a result moves is worked out again from the world as it
 * is now: chemistry and morale (as a mod for the difference since 4 am; the captains and starters stay the 4 am ones), the dressing room's response to the match
 * before, and (in `pausedInput`) the rivals. Without a change it returns the same input.
 */
export function refreshInput(w: World, p: PausedMatch): PausedMatch['input'] {
  const { prep } = p;
  const rot = rotationOf(w.save, w.bundles.values());
  const night = nightOptsFor(w.save, w.roster, w.h, p.date, prep.oppId, prep.values, rot, prep.captains ? { captains: prep.captains, latest: prep.latest } : undefined, w.squad).opts.night!;
  const fresh = feel(nudgesFor({ chemistry: prep.sick ? undefined : night.chemistry, morale: night.morale, captain: night.captain, rules: rot.rules }));
  const frozen = feel(prep.nudges ?? []);
  const sum = (ns: readonly Nudge[], a: string) => ns.filter((x) => x.axis === a).reduce((t, x) => t + x.d, 0);
  const delta: Mod[] = AXES.flatMap((a) => { const d = sum(fresh, a) - sum(frozen, a); return d ? [{ axis: a, d, why: SINCE_4AM, kind: 'ability' as const }] : []; });
  const prev = [...w.past, ...w.matches].filter((x) => x.date < p.date).pop();
  const dr = prep.rotation ? undefined : dressingRoom(prev);
  const now: Mod[] = [...delta, ...(dr ? [dr] : [])];
  const pre = p.input.pre ?? [];
  const had = pre.filter((m) => m.why === SINCE_4AM || m.why === DR);
  if (JSON.stringify(had) === JSON.stringify(now)) return p.input;
  return { ...p.input, pre: [...pre.filter((m) => m.why !== SINCE_4AM && m.why !== DR), ...now] };
}
