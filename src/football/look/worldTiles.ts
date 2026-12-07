import type { StoredMatch } from '../store/tables';
import type { SideOf } from '../world/ticker';
import type { WorldMatch } from '../world/types';
import { habitLinkable, type LinkSubject } from './linkText';

/** A result tile of the round-up: the score, and where each goal sits in the 90 minutes. Pure; the reads are in worldRoundup. */

export interface TileGoal {
  minute: number;
  /** The side the goal counted for: 0 the tile's home club, 1 its away club. */
  side: 0 | 1;
  name: string;
  own?: boolean;
  link?: Pick<LinkSubject, 'kind' | 'id'>;
  /** One of Brabo's habit players: his name is shown whole. */
  habit?: true;
}

export interface Tile {
  id: string;
  home: string;
  away: string;
  score: [number, number];
  /** Empty when no scorers are on record: the tile then shows the score and no 90-minute line. */
  goals: TileGoal[];
}

/** A pip is 14 px on a line about 280 px long: two pips closer than this share a lane. */
export const PIP_GAP = 6;
/** Stored minutes run to 95 after the 90th; the line ends at 90. */
export const pipLeft = (minute: number): number => (Math.min(Math.max(minute, 0), 90) / 90) * 100;

/** A lane (0, 1, 2 ...) for each pip so that no two in a lane sit closer than `PIP_GAP` per cent. Same order as the input. */
export function pipLanes(minutes: number[]): number[] {
  const order = minutes.map((m, i) => ({ at: pipLeft(m), i })).sort((a, b) => a.at - b.at || a.i - b.i);
  const lastIn: number[] = [];
  const lanes = new Array<number>(minutes.length).fill(0);
  for (const { at, i } of order) {
    let lane = lastIn.findIndex((last) => at - last >= PIP_GAP);
    if (lane === -1) lane = lastIn.length;
    lastIn[lane] = at;
    lanes[i] = lane;
  }
  return lanes;
}

export interface ScorerLine { name: string; minutes: number[]; own: boolean; link?: TileGoal['link']; habit?: true }

/** The scorers under one side: a name once with all his minutes. An own goal is its own line, marked as one. */
export function scorerLines(goals: TileGoal[], side: 0 | 1): ScorerLine[] {
  const lines = new Map<string, ScorerLine>();
  for (const g of goals.filter((x) => x.side === side).sort((a, b) => a.minute - b.minute)) {
    const key = `${g.own ? 'own' : 'goal'}:${g.link ? `${g.link.kind}:${g.link.id}` : g.name}`;
    const line = lines.get(key) ?? { name: g.name, minutes: [], own: Boolean(g.own), link: g.link, ...(g.habit || g.link?.kind === 'habit' ? { habit: true as const } : {}) };
    line.minutes.push(g.minute);
    lines.set(key, line);
  }
  return [...lines.values()];
}

/** The goals of a world match, from its stored scorers. An own goal counts for the other side than its scorer's. */
export function goalsOfWorldMatch(m: WorldMatch, sideOf: SideOf, nameOf: (personId: string) => string | undefined): TileGoal[] {
  return m.scorers.map((s) => {
    const side = sideOf(m, s.personId);
    return {
      minute: s.minute, side: s.own ? (1 - side) as 0 | 1 : side, name: nameOf(s.personId) ?? 'Unknown',
      ...(s.own ? { own: true } : {}), link: { kind: 'person' as const, id: s.personId },
    };
  });
}

/**
 * The goals of one of Brabo's own matches, from its credits, with the home and away sides and the score the way round
 * the match was played. A loaned-in real player opens his person page; one of the squad opens his own.
 */
export function braboMatchTile(m: StoredMatch, habits?: ReadonlySet<string>): Tile {
  const home = m.braboHome ? 0 : 1;
  const goals: TileGoal[] = [];
  for (const c of m.credits ?? []) {
    if (c.kind !== 'goal' && c.kind !== 'opp-goal') continue;
    const chance = m.events.chances[c.i];
    if (!chance) continue;
    const ours = c.kind === 'goal';
    const real = ours ? c.player.match(/^(?:youth:)?real:(.+)$/)?.[1] : undefined;
    goals.push({
      minute: chance.minute, side: (ours ? home : 1 - home) as 0 | 1, name: c.name,
      ...(ours && !real ? { habit: true as const } : {}),
      // A habit with no player row, or an academy place, has no page to open: his name stays plain.
      ...(ours && !real ? (habitLinkable(c.player, habits) ? { link: { kind: 'habit' as const, id: c.player } } : {}) : { link: { kind: 'person' as const, id: real ?? c.player } }),
    });
  }
  return { id: m.id, home: m.home, away: m.away, score: m.braboHome ? m.score : [m.score[1], m.score[0]], goals };
}
