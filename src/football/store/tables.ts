// Rows in the fb* tables. Football writes only to these.
import type { Ballot, CongressRecord } from '../congress/congress';
import type { BondState } from '../cast/bonds';
import type { CastId } from '../content/desk/types';
import type { LevelMove } from '../pyramid/movement';
import type { DayKey } from '../../domain/dates';
import type { Headline } from '../world/storyteller';
import type { Bracket } from '../pyramid/cups';
import type { EventId, EventState } from '../events';
import type { OldSelf } from '../pyramid/oldSelves';
import type { Rival } from '../rivals';
import type { Contract } from '../contracts';
import type { MasterState } from '../master/state';
import type { Offer } from '../money';
import type { HabitId } from '../squad';
import type { Part4State } from '../story4/types';
import type { Played, Row } from '../table';
import type { Axis, AxisFlags, AxisValues, Comp, MatchEvents, Result, Tier } from '../types';
import type { Continental } from '../continental';
import type { Credit, OppXiPlayer, XiPlace } from '../players/types';
import type { YouthLink } from '../players/youth';
import type { TreeEngine, TreeUser } from '../tree/types';
import type { StaffEvent } from '../tree/staffLines';
import type { GlobeEngine, GlobeUser } from '../globe/types';
import type { Chemistry, Morale, Tactic, TeamSheet } from '../rotation/night';
import type { TalkOutcome } from '../talks';
import type { CallPick, MatchInput } from '../engine';
import type { MatchdayPlan, PickTile } from '../matchday';
import type { DeskState } from '../desk/types';
import type { FogState, ScoutEffect } from '../fog/fog';
import type { Scout } from '../scouts/scouts';
import type { LeaguePace } from '../pace';
import type { Redrawn } from '../pyramid/redraw';
import type { BuildState } from '../build/build';
import type { BundleState } from '../ground';
import type { TalkRow } from '../market/market';
import type { Move } from '../market/relations';

export type CrestOpt = 'a' | 'b' | 'c' | 'd' | 'e';
export interface FbSave {
  /** The weekly Storymaster's story, queued moves and chronicle (never shown raw). */
  master?: MasterState;
  loanOutRevision?: number;
  id: 'save';
  founded: DayKey;
  switch2a?: { on: DayKey };
  scouts?: Scout[];
  scoutLog?: { day: DayKey; e: ScoutEffect }[];
  season: number;
  phase: 'season' | 'event';
  /** Next season day to play (1–42), or next event day (1–n). */
  day: number;
  event?: { id: EventId; days: number };
  eventState: EventState;
  lastPlayed?: DayKey;
  captain?: Axis;
  /** The captain each week, oldest first. */
  captains: Axis[];
  harmonyAt?: number;
  /** Ability ids equipped (up to 3), and every ability earned. */
  slots: string[];
  earned: { id: string; date: DayKey }[];
  budget: number;
  buzz: boolean;
  /** Match sound was switched on at the live match (it still needs a tap each time to start). Old saves: off. */
  matchSound?: boolean;
  /** Monday of the week the armband was last picked (Harmony counts weeks, not taps). */
  captainWeek?: DayKey;
  wcCountry?: string;
  ownSponsor?: { name: string; slot: string };
  crest: { step: 1 | 2 | 3 | 4 | 5; opt: CrestOpt };
  shirt: string;
  rivals: Rival[];
  met: string[];
  physioRoom: boolean;
  awakenings: Partial<Record<Axis, number[]>>;
  firstRunDone: boolean;
  /** Old Selves retired at a season's end: they play on in the Old Selves Cup. */
  retired?: OldSelf[];
  /** The last season whose end screens were seen. */
  seenSeasonEnd?: number;
  /** Every awakening, oldest first, and how many of them have been shown. */
  awakeLog?: { axis: Axis; band: 11 | 16 | 18; date: DayKey }[];
  awakeSeen?: number;
  /** One contract per squad member still at the club. */
  contracts?: Contract[];
  /** Habits sold: Football stops tracking them; Health never does. */
  sold?: HabitId[];
  sponsors?: (Offer & { since: number; /** A quarter of the first season paid on signing (O41). */ advance?: { season: number; amount: number } })[];
  /** The signing moment waiting to be seen (O41 #4). */
  signed?: { brand: string; slot: Offer['slot']; perSeason: number; seasons: number; advance: number; since: number; risk: Offer['risk']; line: string };
  /** Offers waiting between seasons. */
  offers?: Offer[];
  talks?: TalkRow[];
  loanTalks?: TalkRow[];
  loanLeadStatus?: Record<string, 'opened' | 'lapsed'>;
  loanTalkMoves?: Move[];
  walkedOut?: Record<number, string[]>;
  youthSlots?: number;
  staff?: string[];
  /** Last season's income, line by line (millions). */
  income?: { season: number; lines: { name: string; amount: number }[] };
  /** Kits picked on launch day, by season and slot. */
  kits?: { season: number; slot: 'home' | 'away' | 'third'; id: string }[];
  sponsorStyle?: 'A' | 'B' | 'C' | 'R';
  /** A crest step earned by promotion, waiting for its level-up moment. */
  crestPending?: 1 | 2 | 3 | 4 | 5;
  crestHistory?: { step: 1 | 2 | 3 | 4 | 5; opt: CrestOpt | 'keep'; season: number }[];
  /** Playing at Kaai 42 (moving day done), and whether the move is booked for the next break. */
  moved?: boolean;
  moveAtBreak?: boolean;
  /** Buildings finished but not yet shown on their opening night. */
  openings?: string[];
  /** Seasons in which the landlords locked us out once, and the rent rise. */
  lockedOut?: number[];
  rentRaised?: boolean;
  /** Rivals born and not yet shown as a moment. */
  rivalMoments?: string[];
  /** Football engine 2: set once the save has been rebuilt from the logs (players, ratings and cards). */
  engine?: 2;
  /** Bedtime target, minutes after midnight (kept = asleep by it plus 45 minutes). Unset: your usual bedtime. */
  bedtime?: number;
  /** Engine 2, layer 3: the tree as the days played it (research earned, habit counts, track, packs, board, wages). */
  tree?: TreeEngine;
  /** Engine 2, layer 3: the tree as you tapped it (techs, boons, bounties, packs opened, moments seen). */
  treeUser?: TreeUser;
  /** Engine 2, layer 4: the world as the days played it (loans at the club, nations, breaks, duty, trials). */
  globe?: GlobeEngine;
  /** Engine 2, layer 4: the world as you tapped it (moments seen). */
  globeUser?: GlobeUser;
  // ---- Engine 2, layer 2: rotation ----
  /** The team sheet: starters, unit captains, the set-piece taker (spec §9.1, §16). */
  sheet?: TeamSheet;
  /** The morning tactic, by the day whose match it is for. A day without one is left to the assistant. */
  tactics?: Record<DayKey, Tactic>;
  /** Chemistry by unit, and the last match day it counted. */
  chem?: Chemistry;
  chemOn?: DayKey;
  /** 0 Settled, 1 Up, 2 High. */
  morale?: Morale;
  /** Release 1 (R3 b-lowlog): this week's low-log week, Monday's date and the one habit's axis that still counts. */
  lowLog?: { week: DayKey; axis: Axis };
  /** Matchday §4–§5 (Fork B): taps around the match (the parcel opened, target talks). A user key in play.ts. */
  around?: AroundUser;
  // ---- Matchday depth (spec 2026-11-12 §2, §6) ----
  /** The league matches waiting to be watched or skipped, oldest first: stored as data, rebuilt and replayed to resume. */
  waiting?: PausedMatch[];
  /** The last season day was played on this date and matches of it still wait: the season ends at the next fold, after the assistant finishes any left unwatched. */
  seasonOver?: DayKey;
  /** Before the list: one waiting match. Only read (as the list's first element); the next save removes it. */
  paused?: PausedMatch;
  /** Matches the assistant finished for the owner, to tell them about (written from Task 7, shown from Task 8). */
  notices?: { kind: 'assistant-finished'; ids: string[] }[];
  /** Tempo, width and a played tactic card, by the day whose match it is for (the tactic stays in `tactics`). */
  plans?: Record<DayKey, MatchdayPlan>;
  /** Clubs named by a scouting lead (clubs met before count as scouted too). */
  scouted?: string[];
  /** Tactic cards held: +1 on the axis in a later league match of your choosing (three at most). */
  tacticCards?: Axis[];
  /** The manager's desk (desk spec, step 4): dice handed over, dice spent, clocks, courses. A user key in play.ts. */
  desk?: DeskState;
  switch2b?: { on: DayKey };
  switch3a?: { on: DayKey; season?: number; seedDate?: DayKey };
  worldDesk?: WorldDesk;
  /** The winners and top threes of the season and monthly awards, this season and the last. */
  worldAwards?: AwardIssue[];
  /** Last seen nemesis, so a story is written only when it changes. */
  nemesis?: { id: string; as: 'person' | 'club' | 'manager' } | null;
  /** The last day a big club was said to be watching a habit player (one a fortnight). */
  watchedOn?: DayKey;
  /** The last nemesis a story was written for. */
  nemesisNamed?: string;
  /** Days each habit player has been in the top 5% of his division's form. */
  watchRun?: Record<string, number>;
  switch4?: { on: DayKey };
  part4?: Part4State;
  weeklyLoans?: { date: DayKey; ids: string[] };
  builds?: BuildState;
  videoLog?: { day: DayKey; club: string }[];
  /** Reports from nights that still have fixtures waiting to be settled. */
  pendingStaffEvents?: Record<DayKey, StaffEvent[]>;
  /** The world in fog (desk spec §4, Fork 2): stamped once with the clubs met before the fog came (12.8 a). */
  fog?: FogState;
  /** Set once the `ended` of every match stored before it existed has been written (migrateSave). */
  endedMigrated?: boolean;
  /** Retired league pace setting retained for old saves. */
  pace?: LeaguePace;
  /** Save format used by the World 2 converter. World 1 backups may omit it. */
  world?: 1 | 2;
  /** The world redrawn (LG-4): when the move was made, where Brabo was placed, the founding weeks, the gifts. */
  redrawn?: Redrawn;
  /** O42: the 28 days before arrival were credited once to the buildings open then (the arrival day). */
  arrivalCredit?: DayKey;
  /** Fork 4: every congress as it sat (engine side, written as a new season begins): the season's rule twists. */
  congress?: CongressRecord[];
  /** Fork 4: Brabo's votes, by the season the congress is for. A user key in play.ts. */
  ballot?: Record<number, Ballot>;
  /** Fork 4: the cast's bonds as the days folded them in (engine side). */
  bonds?: BondState;
  /** Fork 4: the highest rank scene seen, by cast member. A user key in play.ts. */
  castSeen?: Partial<Record<CastId, number>>;
}

/** What a league match needs to be finished later: who, where, and the night as it was set at 4 am. */
export interface PausedPrep {
  day: number; matchday?: number; comp: Comp; round?: string; home: string; away: string; oppId: string; braboHome: boolean;
  values: AxisValues; flags: AxisFlags; xi: XiPlace[]; setPiece?: string; tactic: { pick: Tactic; by: 'you' | 'assistant' };
  /** Opponent starters and their ratings when the fixture was set up. */
  oppXi?: OppXiPlayer[];
  worldRatings?: [number, number]; // Home and away club ratings at setup, for result stories.
  /** The unit captains and the session the starters came from at 4 am: a refresh keeps them (a late log never changes a set-up match). */
  captains?: Partial<Record<Axis, string>>; latest?: string[];
  nudges?: { axis: Axis; d: number; why: string }[]; loansPlayed?: string[]; rotation: boolean; sick: boolean; auto: boolean;
  derby: boolean; vsHigher: boolean; rival: boolean; oldSelf: boolean; braboTier: Tier; pens?: boolean;
  /** League pace (O36): the match's place in its day when more than one league matchday is played (1 or more). */
  slot?: number;
  /** A cup, continental or play-off match: its leg or place in the night (1 or 2), part of its id. */
  leg?: 1 | 2;
}
export interface PausedMatch {
  id: string; date: DayKey; season: number;
  /** When the night set it up (epoch ms). */
  setupAt?: number;
  /** The engine's input as set up at 4 am, without the rival's twist (rebuilt from the save), the plan or the calls. */
  input: Omit<MatchInput, 'rival' | 'plan' | 'calls' | 'callMenu' | 'watch' | 'halfSeen'>;
  rivalTwist?: 'rival' | 'antigoon';
  /** The club's style, and whether it counted as scouted at 4 am (style only: a 1 or 2 at the desk). */
  style: string; scouted: boolean | 'style';
  prep: PausedPrep;
  /** The owner's calls so far, a half-time change, and whether half-time has been seen. */
  picks: CallPick[]; half2?: Tactic; halfSeen?: boolean;
  /** Kick-off has been pressed: its input was refreshed then and is never refreshed again. */
  kicked?: boolean;
}
/** The morning parcel opened (by logging day) and the target talks held. */
export interface AroundUser { parcel?: DayKey; talks?: TalkOutcome[] }
/** `tier` is the club's division (world 2: 1–8, or POOL for the outside pool, which plays no league). */
export interface FbClub { id: string; tier: Tier; rating: number; style: string; old?: OldSelf; folded?: boolean; /** World 2: waiting in the outside pool. */ pool?: boolean }
interface DoubleUp { id: string; from: Tier; swap: string; rating: number }

export interface FbSeason {
  id: number;
  /** World 2 (ledger O38): eight divisions of 12 and the 28-day calendar. Absent: the old world. */
  world?: 2;
  /** Set when a World 2 season begins after the 2b switch. */
  noBreaks?: true;
  start: DayKey;
  /** Division to rounds of [home, away]. World 2 has 22 rounds. */
  fixtures: Record<Tier, [string, string][][]>;
  results: Record<Tier, Played[]>;
  tierOf: Record<string, Tier>;
  deductions: Record<string, number>;
  bigcup: Bracket;
  tiercups: Record<string, Bracket>;
  /** The Continental Cup this season (every season; Brabo play only when in the field). */
  continental?: Continental;
  /** The Club World Cup, played in the event days after this season, when Brabo won the Continental Cup. */
  clubworld?: Bracket;
  playoffs: Partial<Record<Tier, { semis: [string, string][]; semiWinners?: string[]; final?: [string, string]; winner?: string }>>;
  /** The night this season's end was settled (the big-moment check reads it). */
  endedOn?: DayKey;
  final?: {
    tables: Record<Tier, Row[]>; up: Partial<Record<Tier, string[]>>; down: Partial<Record<Tier, string[]>>; /** A double promotion (11 Nov). */ double?: DoubleUp;
    /** World 2: Brabo's level check moved it one extra step, and who made room. */
    level?: LevelMove;
    /** World 2: Division Eight's bottom three out to the pool, and the pool clubs in. */
    pool?: { out: string[]; in: string[] };
  };
  summary?: { tables: Record<Tier, Row[]>; topScorers: { personId: string; goals: number }[];
    /** News folded from older rows: counts by kind and the heaviest headlines. */
    news?: { counts: Record<string, number>; top: string[] } };
  /** Player records taken at season end, before the new season resets goals and changes ratings. */
  playerSummary?: Record<string, { goals: number; rating: number }>;
  dates: Record<number, DayKey>;
  /** Division places at the opening of the current world transfer window. */
  worldWindow?: { start: number; places: Record<string, number> };
  /** League pace (O36): the league stopped here for every division once the title was safe (matchdays played, the day). */
  leagueEnded?: { matchday: number; date: DayKey };
  /** Where each person stood at the last monthly award: games, marks and goals so far this season. */
  awardBase?: Record<string, [number, number, number]>;
  /** Points deductions decided at this season's end, applied to the next. */
  nextDeductions?: Record<string, number>;
}
/** How a match ended; old rows (no `ended`) read as watched only when played live (not auto) and seen. */
export const endedOf = (m: Pick<StoredMatch, 'ended' | 'auto' | 'watched'>): 'watched' | 'skipped' | 'assistant' =>
  m.ended ?? (!m.auto && m.watched ? 'watched' : 'assistant');

export interface StoredMatch {
  id: string;
  /** When the night set the match up (epoch ms), so the Power record window of the next match starts there. */
  setupAt?: number;
  date: DayKey;
  season: number;
  day: number;
  comp: Comp;
  round?: string;
  home: string;
  away: string;
  /** The other side: a club id, or a nation id in the World Cup. */
  opp: string;
  braboHome: boolean;
  values: AxisValues;
  flags: AxisFlags;
  events: MatchEvents;
  score: [number, number];
  result: Result;
  pens?: [number, number];
  /** Seen in any way (watched, skipped, or replayed). Kept for old readers; `ended` says how. */
  watched: boolean;
  /** How it ended: played live, skipped to the score, or finished by the assistant at the next 4 am. Read it with `endedOf`. */
  ended?: 'watched' | 'skipped' | 'assistant';
  rotation: boolean;
  auto: boolean;
  /** 1 or 2 on a double-header night. */
  leg?: 1 | 2;
  derby?: boolean;
  big?: boolean;
  /** Engine 2: who played, and who scored and saved. */
  xi?: XiPlace[];
  credits?: Credit[];
  /** Layer 2: the tactic it played (and whether the assistant chose it), and the nudges on each axis. */
  tactic?: { pick: Tactic; by: 'you' | 'assistant' };
  nudges?: { axis: Axis; d: number; why: string }[];
  /** Matchday depth: the plan it played (tempo, width, a half-time change, a card) and the read's line. */
  plan?: MatchdayPlan & { half2?: Tactic; read?: string };
  /** After a league win: the pick of three, and the tile chosen. */
  pick?: { tiles: PickTile[]; chosen?: number };
}
export interface FbSquadRow {
  id: string; kind: 'youth'; name: string; axis: Axis; potential: 3 | 4 | 5; what: string; exercise: boolean; season: number;
  /** Days its habit was logged (engine 2: the same as sessions). */
  logged: DayKey[];
  /** trial (layer 4): came to the trials and waits to be tied to a habit until `trialUntil`. */
  status: 'trial' | 'growing' | 'promoted' | 'left';
  /** Layer 4: a trialist's last day to be tied to a habit, the week's sleep style that brought it, and a nation from abroad. */
  trialUntil?: DayKey;
  style?: 'early' | 'long' | 'short' | 'mixed';
  nation?: string;
  /** Layer 4: the last night it grew, and by how much (the morning reveal). */
  lastGrow?: { on: DayKey; n: number };
  leftOn?: DayKey;
  /** Engine 2 (spec §9.2): the real habit it is tied to; without one it is never counted. */
  link?: YouthLink;
  sessions?: DayKey[];
  growth?: number;
  realId?: string;
  arrivedOn?: DayKey;
  noLoan?: boolean;
  loanFormUntil?: DayKey;
  /** Nights that added growth. */
  grown?: DayKey[];
}
export interface WorldIssue {
  date: DayKey;
  ids: string[];
  /** Freeze the typeset lines. Older issue records can still render from their story IDs. */
  lines?: Record<string, string>;
  /** No eligible headline kind today; the items still run as briefs. */
  headline?: boolean;
}

export interface AwardIssue {
  date: DayKey;
  season: number;
  period: 'season' | 'month';
  awards: { award: 'player' | 'boot' | 'young' | 'manager'; tier?: number; ranked: { id: string; name: string; habit: boolean; value: number }[] }[];
}

export interface WorldDesk {
  front: WorldIssue;
  roundups: WorldIssue[];
  used: { id: string; date: DayKey }[];
  dotSeen?: DayKey;
  /** World was opened on this day: stories dated that day (a signing made today) are seen. */
  dotToday?: DayKey;
  headlines?: Headline[];
}

export interface FbNews { id: string; date: DayKey; kind: 'back' | 'world' | 'roundup' | 'club' | 'press' | 'studio'; text: string; clubId?: string; lineId?: string; matchId?: string; answered?: number; parcel?: 'squad'; matchIds?: string[] }
export type FbBundle = BundleState;
