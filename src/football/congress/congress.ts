// The federation congress (desk-and-world spec §6, w-congress A, decision 12.6 a). Pure: no React, no Dexie.
//
// - Before every season the federation votes on 2 or 3 motions, drawn by the season's seed from the writing chat's
//   twenty (`content/desk/motions.ts`). Only motions whose rule twist the game can play are drawn (`WIRED`): a motion
//   that passed and then did nothing would be a lie. The rest join the ballot as their rules are wired.
// - Each club leans by its owner kind and its region's pride (`seatOf`: league.json's clubs, or world 2's from world.json), and a friend or a foe of Brabo is pulled
//   toward or away from Brabo's vote. Brabo has one vote.
// - Motions that pass are that season's rule twists (`twistsOf`). How Brabo votes moves opinions (`voteMoves`, fed to
//   relations as `votes`). Nothing here touches a match's odds through relations.
import type { DayKey } from '../../domain/dates';
import { MOTIONS, seatOf, type Lean, type Motion, type TwistKey } from '../content/desk';
import type { Move } from '../market/relations';
import { hashSeed, rng, shuffle } from '../rng';

/**
 * The twists the game plays today. A motion is drawn for a ballot only when its twist is here. Every twist here reads
 * the pyramid as it is (clubs per division, bands), never a fixed size. `four-up` plays in both worlds: world 1's
 * `seasonEnd` and world 2's `seasonEnd2` (top three up, a playoff of 4th to 7th, bottom four down; the level check
 * unchanged).
 */
export const WIRED: TwistKey[] = ['away-win-four', 'four-up', 'loan-cap', 'solidarity', 'spending-rule'];
export const BALLOT_POOL: Motion[] = MOTIONS.filter((m) => WIRED.includes(m.twist.key));
export const motionById = (id: string): Motion | undefined => MOTIONS.find((m) => m.id === id);

/** A friend (or a foe) at or beyond this opinion is pulled one step toward (or away from) Brabo's vote. */
export const PULL_AT = 40;
/** Opinion moved by Brabo's vote on clubs that care strongly (a lean of ±2): with them warms, against them cools. */
export const VOTE_MOVE = 3;
export const OWN_ID = 'bra';

export type Vote = 'for' | 'against' | 'abstain';
/** Brabo's ballot for one congress: a vote per motion. Unvoted motions are abstentions. */
export type Ballot = Record<string, Vote>;

/** The congress before season `next` is held as that season begins; its ballot is drawn by its seed. */
export function ballotFor(next: number): Motion[] {
  const r = rng(hashSeed('congress', String(next)));
  const n = r() < 0.5 ? 2 : 3;
  return shuffle(r, BALLOT_POOL).slice(0, Math.min(n, BALLOT_POOL.length));
}

const clampLean = (x: number): Lean => Math.max(-2, Math.min(2, Math.round(x))) as Lean;
/**
 * How a club's seat leans on a motion: its owner kind plus its region's pride, −2 to 2. Old selves sit neutral, and so
 * does a club with no seat (`seatOf` has none for it): it still votes, pulled by its opinion of Brabo.
 */
export function seatLean(m: Motion, club: string): Lean {
  const seat = seatOf(club);
  if (!seat || seat.owner === 'old-self') return 0;
  return clampLean((m.leans[seat.owner] ?? 0) + (m.regions?.[seat.region] ?? 0));
}
const dir = (v: Vote) => (v === 'for' ? 1 : v === 'against' ? -1 : 0);
const voteOf = (lean: number): Vote => (lean > 0 ? 'for' : lean < 0 ? 'against' : 'abstain');

export type WhyVote = 'seat' | 'friend' | 'foe';
/** One club's vote: its seat, pulled by its opinion of Brabo when Brabo has voted. */
export function clubVote(m: Motion, club: string, opinion: number, brabo: Vote): { vote: Vote; why: WhyVote } {
  let lean: number = seatLean(m, club);
  let why: WhyVote = 'seat';
  const d = dir(brabo);
  if (d && opinion >= PULL_AT && Math.sign(lean) !== d) { lean += d; why = 'friend'; }
  else if (d && opinion <= -PULL_AT && Math.sign(lean) !== -d) { lean -= d; why = 'foe'; }
  return { vote: voteOf(lean), why };
}

export interface MotionResult {
  id: string;
  for: number; against: number; abstain: number;
  passed: boolean;
  /** Brabo's own vote, counted `votes` times. */
  brabo: Vote; votes: number;
  /** Clubs won by lobbying in a previously stored result. */
  lobbied?: string[];
  /** Friends or foes pulled by their opinion of Brabo. */
  pulled: string[];
}
/** The count on one motion. It passes on more seats for than against. */
export function tally(m: Motion, clubs: string[], opinion: (club: string) => number, brabo: Vote): MotionResult {
  const out: MotionResult = { id: m.id, for: 0, against: 0, abstain: 0, passed: false, brabo, votes: 1, pulled: [] };
  for (const c of clubs) {
    if (c === OWN_ID) continue;
    const v = clubVote(m, c, opinion(c), brabo);
    out[v.vote]++;
    if (v.why !== 'seat') out.pulled.push(c);
  }
  out[brabo]++;
  out.passed = out.for > out.against;
  return out;
}

/** A congress as it sat: stored in the save (engine side), read by the season's rules and by relations. */
export interface CongressRecord {
  /** The season it set the twists for. */
  season: number;
  /** The day it sat (the new season's first day). */
  on: DayKey;
  motions: MotionResult[];
  /** Opinion moves from how Brabo voted: clubs who cared strongly, with Brabo (+) or against (−). */
  moves: { club: string; d: number; motion: string }[];
}

/** The congress sits: every motion counted, and Brabo's votes turned into opinion moves. */
export function sitCongress(season: number, on: DayKey, clubs: string[], opinion: (club: string) => number, ballot: Ballot): CongressRecord {
  const motions = ballotFor(season);
  const results = motions.map((m) => tally(m, clubs, opinion, ballot[m.id] ?? 'abstain'));
  const moves: CongressRecord['moves'] = [];
  for (const m of motions) {
    const d = dir(ballot[m.id] ?? 'abstain');
    if (!d) continue;
    for (const c of clubs) {
      if (c === OWN_ID) continue;
      const lean = seatLean(m, c);
      if (Math.abs(lean) === 2) moves.push({ club: c, d: Math.sign(lean) === d ? VOTE_MOVE : -VOTE_MOVE, motion: m.id });
    }
  }
  return { season, on, motions: results, moves };
}

/** The relations hook (Fork 3's `votes`): every congress's moves, dated the day it sat. */
export function voteMoves(records: CongressRecord[] | undefined): Move[] {
  return (records ?? []).flatMap((r) => r.moves.map((x) => ({
    club: x.club, d: x.d, day: r.on, kind: 'vote' as const,
    why: `${x.d > 0 ? 'You voted with them' : 'You voted against them'} on ${motionById(x.motion)?.name.toLowerCase() ?? 'a motion'}`,
  })));
}

/** The rule twists in force in a season: the motions that passed at the congress before it. */
export function twistsOf(records: CongressRecord[] | undefined, season: number): Map<TwistKey, number> {
  const out = new Map<TwistKey, number>();
  const rec = records?.find((r) => r.season === season);
  for (const res of rec?.motions ?? []) {
    const m = res.passed ? motionById(res.id) : undefined;
    if (m) out.set(m.twist.key, m.twist.value);
  }
  return out;
}

/** The season's rules as the game reads them, from the twists in force. Without a congress: the usual rules. */
export interface SeasonRules {
  /** Points for an away win (3, or 4 under `away-win-four`). */
  awayWin: number;
  /** Clubs up and down at each boundary (3, or 4 under `four-up`). */
  upDown: 3 | 4;
  /** Loan-market fees, as a share (1, or 0.8 under `loan-cap`). */
  loanFee: number;
  /** Share of Crown League TV money passed down the pyramid, % (0, or 10 under `solidarity`). */
  solidarity: number;
  /** How much likelier "financial trouble" is for a club above its division's band (1, or 2 under `spending-rule`). */
  trouble: number;
}
export const USUAL_RULES: SeasonRules = { awayWin: 3, upDown: 3, loanFee: 1, solidarity: 0, trouble: 1 };
export function seasonRules(records: CongressRecord[] | undefined, season: number): SeasonRules {
  const t = twistsOf(records, season);
  return {
    awayWin: t.has('away-win-four') ? t.get('away-win-four')! : 3,
    upDown: t.has('four-up') ? 4 : 3,
    loanFee: t.has('loan-cap') ? 0.8 : 1,
    solidarity: t.get('solidarity') ?? 0,
    trouble: t.has('spending-rule') ? t.get('spending-rule')! : 1,
  };
}

/**
 * Solidarity money for a season in division `div` (millions, before the world's money scale): each Crown League club
 * gives pct% of its TV money (`tv`), and the pot is shared by every league club below it, from Division Two to the
 * last division. So the real sizes count (18 a division in world 1, 12 in world 2) and the outside pool never shares.
 */
export function solidarityMoney(div: number, pct: number, tierOf: Record<string, number>, last: number, tv: number): number {
  if (!pct) return 0;
  const divs = Object.values(tierOf);
  const top = divs.filter((t) => t === 1).length, below = divs.filter((t) => t > 1 && t <= last).length;
  const share = (tv * pct) / 100;
  return div === 1 ? -share : below ? (share * top) / below : 0;
}
