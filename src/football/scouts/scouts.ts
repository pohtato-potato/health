import type { DayKey } from '../../domain/dates';
import { tierName } from '../data/load';
import { dieFromScore } from '../desk/dice';
import { clockFilled, openClocks } from '../desk/rules';
import { segmentsFor } from '../desk/types';
import { beforeAfter, clockSize, FACTS, pctOf, revealFor, scopeOf, type Fact, type ScoutEffect } from '../fog/fog';
import type { FbSave } from '../store/tables';
import type { Tier } from '../types';

export interface Scout { id: 's1' | 's2' | 's3'; name: string; target: string; filled: number }
export interface ScoutWorld { clubs: { id: string; name: string; tier: number; facts: Set<Fact> }[]; ownTier: number; people?: boolean }

export function covered(world: ScoutWorld, target: string): ScoutWorld['clubs'] {
  const scope = scopeOf(target);
  return scope.kind === 'club'
    ? world.clubs.filter((c) => c.id === scope.id)
    : world.clubs.filter((c) => c.tier === (scope.kind === 'div' ? scope.tier : 0));
}

export function targetName(world: ScoutWorld, target: string): string {
  const scope = scopeOf(target);
  if (scope.kind === 'abroad') return 'the clubs abroad';
  if (scope.kind === 'div') return tierName(scope.tier as Tier);
  return world.clubs.find((c) => c.id === scope.id)?.name ?? 'a club';
}

function findable(world: ScoutWorld, target: string): boolean {
  const clubs = covered(world, target);
  if (world.people && (target === 'abroad' || clubs.length > 0)) return true;
  return clubs.length > 0 && Object.values(revealFor(target, clubs)).some((facts) => facts.length > 0);
}

export function scoutTargets(world: ScoutWorld): { id: string; name: string }[] {
  const mine = world.clubs.filter((c) => c.tier === world.ownTier)
    .sort((a, b) => pctOf(a.facts) - pctOf(b.facts) || a.name.localeCompare(b.name));
  const others = world.clubs.filter((c) => c.tier !== world.ownTier)
    .sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
  const divisions = [1, 2, 3, 4, 5, 6, 7, 8].filter((tier) => tier !== world.ownTier);
  return [
    `div:${world.ownTier}`, ...mine.map((c) => c.id), ...divisions.map((tier) => `div:${tier}`), 'abroad', ...others.map((c) => c.id),
  ].filter((id) => findable(world, id)).map((id) => ({ id, name: targetName(world, id) }));
}

/** Keeps a club assignment in the club's current division, including after a move. */
function nextTarget(world: ScoutWorld, target: string): string | undefined {
  if (findable(world, target)) return target;
  const scope = scopeOf(target);
  const club = scope.kind === 'club' ? world.clubs.find((c) => c.id === scope.id) : undefined;
  const tier = scope.kind === 'div' ? scope.tier : scope.kind === 'abroad' ? 0 : club?.tier;
  const unknown = world.clubs.filter((c) => c.tier === tier && c.facts.size < FACTS.length)
    .sort((a, b) => a.name.localeCompare(b.name));
  const following = club && unknown.find((c) => c.name.localeCompare(club.name) > 0);
  return (following ?? unknown[0])?.id;
}

export const scoutIdle = (world: ScoutWorld, target: string): boolean => nextTarget(world, target) === undefined;

export function scoutNight(scouts: Scout[], world: ScoutWorld, yesterdayScore: number | undefined, date: DayKey): { scouts: Scout[]; log: { day: DayKey; e: ScoutEffect }[] } {
  const view = { ...world, clubs: world.clubs.map((c) => ({ ...c, facts: new Set(c.facts) })) };
  const segments = segmentsFor(yesterdayScore === undefined ? 1 : dieFromScore(yesterdayScore));
  const log: { day: DayKey; e: ScoutEffect }[] = [];
  const next = scouts.map((scout) => {
    const target = nextTarget(view, scout.target);
    if (!target) return { ...scout, filled: 0 };
    const filled = (target === scout.target ? scout.filled : 0) + segments;
    if (filled < clockSize(target)) return { ...scout, target, filled };
    const clubs = covered(view, target);
    const reveal = revealFor(target, clubs);
    const [before, after] = beforeAfter(clubs, reveal);
    log.push({ day: date, e: { kind: 'scout', target, reveal, before, after } });
    for (const club of clubs) for (const fact of reveal[club.id] ?? []) club.facts.add(fact);
    return { ...scout, target: nextTarget(view, target) ?? target, filled: 0 };
  });
  return { scouts: next, log };
}

const STAFF: Pick<Scout, 'id' | 'name'>[] = [
  { id: 's1', name: 'Mira Osei' },
  { id: 's2', name: 'Tom Varga' },
  { id: 's3', name: 'Inés Calderón' },
];

export function seedScouts(save: Pick<FbSave, 'desk'>, nextOpponentTier: number): Scout[] {
  const { desk } = save;
  const spends = [...(desk?.spends ?? [])].reverse();
  const targets = [...new Set(spends.flatMap((s) => s.job === 'scout' && s.target ? [s.target] : []))];
  const clocks = desk ? openClocks(desk).filter((clock) => clock.job === 'scout') : [];
  return STAFF.map((scout, i) => {
    const target = targets[i] ?? `div:${nextOpponentTier}`;
    const clock = clocks.findLast((clock) => clock.target === target);
    const filled = desk && clock ? Math.min(clockFilled(desk, clock), clockSize(target) - 1) : 0;
    return { ...scout, target, filled };
  });
}
