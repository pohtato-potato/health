import { poisson } from '../otherMatches';
import { int, pick, rng } from '../rng';
import { clamp } from '../types';
import { peopleAt } from './people';
import type { Person, Position, WorldMatch } from './types';

const GOAL_WEIGHT: Record<Position, number> = { FW: 5, MF: 3, DF: 1, GK: 0 };

export function pickScorer<T extends { position?: Position; rating: number }>(xi: T[], r: () => number): T | undefined {
  const weights = xi.map((p) => GOAL_WEIGHT[p.position ?? 'MF'] * Math.max(0, p.rating));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total === 0) return undefined;
  let draw = r() * total;
  return xi.find((_, i) => (draw -= weights[i]) < 0);
}

function matchMinute(r: () => number): number {
  const minute = int(r, 1, 90);
  return minute === 90 ? 90 + int(r, 0, 5) : minute;
}

type MatchDraw = Pick<WorldMatch, 'id' | 'season' | 'day' | 'comp' | 'home' | 'away' | 'score'> & {
  xiH: Person[]; xiA: Person[]; seed: number;
};

export function worldMatch({ xiH, xiA, seed, ...match }: MatchDraw): WorldMatch {
  const r = rng(seed);
  const scorers: WorldMatch['scorers'] = [];
  const drawGoals = (count: number, xi: Person[], defending: Person[]) => {
    for (let i = 0; i < count; i++) {
      const own = r() < 1 / 30 ? pick(r, defending.filter((p) => p.position !== 'GK')) : undefined;
      const scorer = own ?? pickScorer(xi, r);
      if (scorer) scorers.push({ personId: scorer.id, minute: matchMinute(r), ...(own ? { own: true } : {}) });
    }
  };
  drawGoals(match.score[0], xiH, xiA);
  drawGoals(match.score[1], xiA, xiH);

  const cards: WorldMatch['cards'] = [];
  const eligible = [...xiH, ...xiA];
  const drawCard = (red: boolean) => {
    if (!eligible.length) return;
    const [p] = eligible.splice(int(r, 0, eligible.length - 1), 1);
    cards.push({ personId: p.id, minute: matchMinute(r), red });
  };
  if (r() < 1 / 12) drawCard(true);
  const yellows = poisson(2, r);
  for (let i = 0; i < yellows; i++) drawCard(false);

  return { ...match, scorers: scorers.sort((a, b) => a.minute - b.minute), cards: cards.sort((a, b) => a.minute - b.minute) };
}

export function markOf(rating: number, goals: number, conceded: number, result: 'W' | 'D' | 'L'): number {
  const outcome = result === 'W' ? 0.6 : result === 'L' ? -0.6 : 0;
  const mark = 6 + (rating - 70) / 25 + goals * 1.2 - conceded * 0.25 + outcome;
  return Math.round(clamp(mark, 1, 10) * 10) / 10;
}

export function serveBans(people: Map<string, Person>, clubId: string): void {
  for (const p of peopleAt(people, clubId)) {
    if (p.banned && p.banned > 0) {
      p.banned--;
      people.set(p.id, p);
    }
  }
}

export function applyMatch(people: Map<string, Person>, m: WorldMatch, xiH: Person[], xiA: Person[]): Map<string, number> {
  // Serve bans already in force before assigning any reds from this match.
  serveBans(people, m.home);
  if (m.away !== m.home) serveBans(people, m.away);
  const goals = new Map<string, number>();
  for (const s of m.scorers) {
    if (!s.own) goals.set(s.personId, (goals.get(s.personId) ?? 0) + 1);
  }
  const applyXI = (xi: Person[], scored: number, conceded: number) => {
    const result = scored > conceded ? 'W' : scored < conceded ? 'L' : 'D';
    for (const player of xi) {
      const p = people.get(player.id);
      if (!p) continue;
      const n = goals.get(p.id) ?? 0;
      p.season.apps++;
      p.total.apps++;
      p.season.goals += n;
      p.total.goals += n;
      const mark = markOf(p.rating, n, conceded, result);
      p.season.marks = Math.round(((p.season.marks ?? 0) + mark) * 10) / 10;
      p.form = [...p.form.slice(-4), mark];
      people.set(p.id, p);
    }
  };
  applyXI(xiH, m.score[0], m.score[1]);
  applyXI(xiA, m.score[1], m.score[0]);
  for (const c of m.cards) {
    const p = people.get(c.personId);
    if (!p) continue;
    if (c.red) {
      p.season.reds++;
      p.banned = 1;
    } else p.season.yellows++;
    people.set(p.id, p);
  }
  return goals;
}
