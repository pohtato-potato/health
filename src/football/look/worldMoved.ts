import { position, standings, type Row } from '../table';
import type { FbSeason } from '../store/tables';

/** "Who moved" on the World front page: a division's table before and after its last matchday played. Pure; no reads. */

type Season = Pick<FbSeason, 'fixtures' | 'results' | 'tierOf' | 'deductions'>;

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 21st. */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${end}`;
}

export interface Mover { id: string; from: number; to: number }

/** "4th to 2nd". */
export const moveWords = (m: Mover): string => `${ordinal(m.from)} to ${ordinal(m.to)}`;

/** Which matchday each ordered pair of a division is played on (home:away to 1-based round). */
function roundsOf(season: Season, tier: number): Map<string, number> {
  const out = new Map<string, number>();
  (season.fixtures[tier as keyof Season['fixtures']] ?? []).forEach((round, i) => round.forEach(([h, a]) => out.set(`${h}:${a}`, i + 1)));
  return out;
}

/** A division's table with only the results of matchdays 1 to `round`. Rounds played ahead of it are left out. */
export function tableAtRound(season: Season, tier: number, round: number, awayWin = 3): Row[] {
  const rounds = roundsOf(season, tier);
  const results = (season.results[tier as keyof Season['results']] ?? []).filter((r) => (rounds.get(`${r.home}:${r.away}`) ?? Infinity) <= round);
  const ids = Object.keys(season.tierOf).filter((id) => season.tierOf[id] === tier);
  return standings(results, ids, season.deductions, awayWin);
}

/**
 * The last matchday of `tier` that may be shown: the latest one with a result, except that when Brabo's own match
 * on it has not been watched (or has not been played yet) it is the one before. 0 means nothing to show.
 * `watched(home, away)` says whether Brabo's match between those two has been watched.
 */
export function lastMatchday(season: Season, tier: number, own: string, watched: (home: string, away: string) => boolean): number {
  const rounds = roundsOf(season, tier);
  const results = season.results[tier as keyof Season['results']] ?? [];
  let latest = 0;
  for (const r of results) latest = Math.max(latest, rounds.get(`${r.home}:${r.away}`) ?? 0);
  if (latest === 0) return 0;
  const pair = season.fixtures[tier as keyof Season['fixtures']]?.[latest - 1]?.find(([h, a]) => h === own || a === own);
  if (!pair) return latest;
  const played = results.some((r) => r.home === pair[0] && r.away === pair[1]);
  return played && watched(pair[0], pair[1]) ? latest : latest - 1;
}

/**
 * The few that are shown: Brabo first when it moved (even if its move is not among the biggest), then the biggest
 * moves, `limit` in all. `moves` is already ordered by size, as `whoMoved` gives it.
 */
export function topMoves(moves: Mover[], first?: string, limit = 3): Mover[] {
  const own = first === undefined ? undefined : moves.find((m) => m.id === first);
  return (own ? [own, ...moves.filter((m) => m !== own)] : moves).slice(0, limit);
}

/**
 * The clubs whose place changed between the tables before and after matchday `round`, the biggest moves first, then the
 * higher new place; at most `limit`. A club that stayed put is not listed.
 */
export function whoMoved(season: Season, tier: number, round: number, awayWin = 3, limit = 5): Mover[] {
  if (round < 2) return []; // before the first matchday there is no table to move from
  const before = tableAtRound(season, tier, round - 1, awayWin), after = tableAtRound(season, tier, round, awayWin);
  const out: Mover[] = [];
  for (const r of after) {
    const from = position(before, r.id), to = position(after, r.id);
    if (from > 0 && from !== to) out.push({ id: r.id, from, to });
  }
  return out.sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from) || a.to - b.to || a.id.localeCompare(b.id)).slice(0, limit);
}
