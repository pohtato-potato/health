// Live reads for the Football screens. Football never writes from here.
import { lastDivision, stageIn, worldOf } from '../pyramid/shape';
import { useLiveQuery } from 'dexie-react-hooks';
import { OWN } from './season';
import { facingNote } from '../world/former';
import { nemesisMeets } from '../world/seasonStories';
import { on3a } from './switch3a';
import { db } from '../../db/db';
import { addDays, dayOfLogging, type DayKey } from '../../domain/dates';
import { clubById, rememberClubs, type AbilityDef, type ClubDef } from '../data/load';
import type { TrainingSession } from '../../domain/types';
import type { Axis, AxisFlags, AxisValues, Mod, Tier } from '../types';
import { comebackOn, loadHealth, nightFor, powerRuleFor, previousSetupMs, squadCondition, type PowerOpts } from './gather';
import { waitingOf } from './waiting';
import { daysOf, seasonLength } from '../calendar';
import { needsFinished } from './dependents';
import { tonightInput } from './play';
import { dressingRoom, lowLogOn } from '../squadCare';
import { opponentFor, type Opponent } from '../opponent';
import type { FbSave, StoredMatch } from './tables';
import { fixturesFor, tonightKnocks, type Fixture } from './tonight';
import { monthAverage } from '../pyramid/oldSelves';
import { seasonChange, type SeasonChange } from '../seasonChange';
import { AXES } from '../types';
import type { FbPlayer, Unit, XiPlace } from '../players/types';
import { rotationOf } from './tree';
import { formationFor, type TreeRotation } from '../tree/rotation';
import type { Formation } from '../players/eleven';
import { membersOf, nightOptsFor, playerCtx, sheetEleven, squadNight } from './players';
import type { SquadMember } from '../players/eleven';
import type { Nudge, Tactic } from '../rotation/night';
import { playersOn } from '../players/catalogue';
import { ratingOf } from '../players/attributes';
import { dutyBonus } from '../globe/duty';
import { globeNight } from './globe';
import { morningFor, type Morning } from './globeActions';
import { callbackLine, isMemoryRival, rivalMemory } from '../story4/memory';

export const useSave = () => useLiveQuery(async () => {
  const save = (await db.fbSave.get('save')) ?? null;
  if (save) rememberClubs(await db.fbClubs.toArray());
  return save;
}, []);

export function useMatches(from: DayKey, to: DayKey) {
  return useLiveQuery(() => db.fbMatches.where('date').between(from, to, true, true).toArray(), [from, to]);
}
export const useMatch = (id: string | null) => useLiveQuery(async () => (id ? (await db.fbMatches.get(id)) ?? null : null), [id]);

export interface Tonight {
  /** What the 10 pm Power line reads: the day's sessions and the week's count against its target. */
  power: { today: TrainingSession[]; weekDone: number; perWeek: number };
  save: FbSave;
  date: DayKey;
  fixture?: Fixture;
  /**
   * O41 1 (O42): a night already used with no match in it (the day between worlds, a break day closed early): no
   * fixture is drawn as tonight's; the next one is here, and it plays tomorrow.
   */
  next?: Fixture;
  opp?: ClubDef;
  /** Tonight's shape so far: 70% today, 30% squad (spec §8); an axis with no data stays as it is. */
  liveValues: AxisValues;
  flags: AxisFlags;
  /** The eleven that would start tonight. */
  xi: XiPlace[];
  /** How tonight adds up (spec §8): today, the squad share, the blend and the capped nudges. */
  today: AxisValues;
  squad: Partial<AxisValues>;
  base: AxisValues;
  nudges: Nudge[];
  total: AxisValues;
  /** Pace counts in full tonight (a day past 20,000 steps, no squad share; O42). */
  paceFull: boolean;
  tactic: { pick: Tactic; by: 'you' | 'assistant' };
  known: AbilityDef[];
  hiddenNote: boolean;
  /** Abilities earned in the last 7 days (the weekly stack). */
  stack: number;
  knocks: Mod[];
  /** Tonight's stored matches once the day is closed. */
  played: StoredMatch[];
  /** Every match of tonight, the first one included (a double-header night has two or more; finding 1, O42). */
  fixtures: Fixture[];
  /** A finished season whose end screens are still to be seen. */
  change?: SeasonChange;
  /** Layer 4: the morning (growth overnight, trialists, the scout line, loans arriving, the break). */
  morning: Morning;
  /** Loans in tonight's eleven, and who sits to make room. */
  loansPlaying: string[];
  loanRested: string[];
  /** Tonight's opponent as the engine sizes it (rating from the save), for Today's shape and matchup bar. */
  oppTonight?: Opponent;
  /** The division tonight's opponent plays in now, and Brabo's (a cup can pair clubs far apart). */
  oppTier?: Tier;
  braboTier?: Tier;
  /** Tonight earns the comeback lift (+1, first fully logged day after a gap). */
  comeback: boolean;
  /** Release 1: squad condition (50–100 %), the dressing room's response after a defeat, and this week's low-log axis. */
  condition: { Power: number; Pace: number };
  respond?: Axis;
  lowLog?: Axis;
  /** What the assistant played for the owner, in words, to show once. */
  notices?: string[];
  /** Tonight's fixture depends on a waiting tie: watch it before 4 am or the assistant plays it. */
  tieNote?: string;
  /** The person, club or manager who has beaten Brabo most in two seasons, when he is in tonight's opposition. */
  nemesisNote?: string;
  rivalNote?: string;
}

/** One line per match the assistant finished: why it had to (a cup, continental or play-off round needed it, or the season was ending). */
export function noticeLines(ms: Pick<StoredMatch, 'comp' | 'opp' | 'round'>[]): string[] {
  return ms.map((m) => `The assistant played ${clubById(m.opp).name} so ${m.comp === 'league' || m.comp === 'friendly' ? 'the season could end' : m.comp === 'playoff' && /semi/i.test(m.round ?? '') ? 'the play-off final could be set' : 'the cup draw could go ahead'}.`);
}

const TIE_WORD: Record<string, string> = { bigcup: 'Big Cup', tiercup: 'tier cup', continental: 'Continental Cup', playoff: 'play-off' };
/** The line for a night whose fixture cannot be drawn until a waiting tie is finished (a later cup round, a play-off). */
async function tieNoteOf(save: FbSave, season: Parameters<typeof needsFinished>[0]['season'] | undefined, date: DayKey,
  fixture: Fixture | undefined, next: Fixture | undefined, roster: ReadonlyMap<string, FbPlayer>): Promise<string | undefined> {
  if (!season || save.phase !== 'season' || save.day > seasonLength(worldOf(season))) return undefined;
  const ids = needsFinished({ save, season }, date, daysOf(worldOf(season))[save.day - 1]);
  const tie = waitingOf(save).find((p) => ids.includes(p.id) && TIE_WORD[p.prep.comp]);
  const waiting = tie && `Watch the ${TIE_WORD[tie.prep.comp]} tie before 4 am, or your assistant plays it so the draw can go ahead.`;
  const opp = fixture?.opp || next?.opp;
  const facing = opp && on3a(save, date)
    ? facingNote(await db.fbPeople.where('clubId').equals(opp).toArray(), opp, roster)
    : undefined;
  return [waiting, next && facing ? facing.replace(' tonight ', ' tomorrow ') : facing].filter(Boolean).join(' ') || undefined;
}

/**
 * Tonight's preview: the one who has done most against Brabo in two seasons, when he meets him. The fold keeps the
 * nemesis in the save (from watched matches only), so this reads one club's people and nothing more.
 */
export async function nemesisNoteOf(save: FbSave, date: DayKey, opp: string | undefined): Promise<string | undefined> {
  const n = save.nemesis;
  if (!opp || !n || !on3a(save, date)) return undefined;
  const there = await db.fbPeople.where('clubId').equals(opp).toArray();
  const manager = there.find((p) => p.kind === 'manager')?.id;
  if (!nemesisMeets({ id: n.id, kind: n.as }, opp, { people: there, manager })) return undefined;
  if (n.as === 'club') return `${clubById(opp).name} have beaten you more than anyone since last season.`;
  const name = there.find((p) => p.id === n.id)?.name;
  if (!name) return undefined;
  return n.as === 'manager'
    ? `${name} is in their dugout. No manager has beaten you more often since last season.`
    : `${name} plays for them. Nobody has scored more against you since last season.`;
}

/** The Power rule and record window a match set up now would use (the same as the night's own, so what is shown is what plays). */
function powerOptsNow(save: FbSave, matches: StoredMatch[]): PowerOpts {
  const now = Date.now();
  return { rule: powerRuleFor(save.season), sinceMs: previousSetupMs([...waitingOf(save), ...matches], now), untilMs: now };
}
export async function loadTonight(date: DayKey): Promise<Tonight | null> {
  const save = await db.fbSave.get('save');
  if (!save) return null;
  rememberClubs(await db.fbClubs.toArray());
  const season = await db.fbSeasons.get(save.season);
  const h = await loadHealth();
  const matches = await db.fbMatches.orderBy('date').toArray();
  const night = nightFor(h, date, powerOptsNow(save, matches));
  const roster = new Map((await db.fbPlayers.toArray()).map((p) => [p.id, p]));
  const played = matches.filter((m) => m.date === date);
  const past = matches.filter((m) => m.date < date);
  const ahead = season ? fixturesFor(save, season) : [];
  // A fixture is only drawn as tonight's when it can still play tonight.
  const waiting = on3a(save, date) ? waitingOf(save).filter((p) => p.date === date) : [];
  const used = !waiting.length && !played.length && Boolean(save.lastPlayed && save.lastPlayed >= date);
  const fixtures = waiting.length ? waiting.map(({ prep }) => ({
    day: prep.day, comp: prep.comp, label: prep.round ?? `Day ${prep.day}`, round: prep.round,
    home: prep.home, away: prep.away, opp: prep.oppId, braboHome: prep.braboHome,
  })) : used ? [] : ahead;
  const next = used ? ahead[0] : undefined;
  const fixture = fixtures[0];
  const bundles = await db.fbBundles.toArray();
  const sick = h.days.get(date)?.status === 'sick';
  const youth = save.switch2a && date >= save.switch2a.on ? await db.fbSquad.toArray() : [];
  const o = nightOptsFor(save, roster, h, date, fixture?.opp, night.values, rotationOf(save, bundles), undefined, youth);
  const team = squadNight(roster, night.values, sick, { ...o.opts, ...globeNight(save, bundles, date, night.flags, sick) });
  const preview = fixture ? await tonightInput(date, save) : undefined;
  const liveValues = preview?.date === date ? preview.input.values : { ...team.values };
  if (preview?.date !== date) for (const a of AXES) if (night.flags[a]) liveValues[a] = night.values[a];
  const opp = fixture?.opp ? clubById(fixture.opp) : undefined;
  const oppSaved = fixture?.opp ? await db.fbClubs.get(fixture.opp) : undefined;
  return {
    save, date, fixture, fixtures, next, opp,
    power: { today: night.input.sessionsToday, weekDone: night.input.weekDoneBefore + night.input.sessionsToday.length, perWeek: night.input.targets.sessionsPerWeek },
    liveValues, flags: night.flags, xi: team.xi,
    today: night.values, squad: team.squad, base: team.base, nudges: team.nudges, total: team.total, paceFull: Boolean(o.opts.full?.includes('Pace')), tactic: o.tactic,
    known: opp?.known ?? [],
    hiddenNote: Boolean(opp?.hidden) && !save.met.includes(opp!.id),
    stack: save.earned.filter((e) => e.date > addDays(date, -7)).length,
    knocks: tonightKnocks(h, date, save.physioRoom),
    played,
    change: await pendingChange(save),
    morning: morningFor(save, await db.fbSquad.toArray(), [...roster.values()], bundles, h, date, fixture, past, season?.noBreaks),
    loansPlaying: team.loansPlayed ?? [], loanRested: team.loanRested ?? [],
    oppTonight: preview?.date === date ? preview.input.opp : opp ? opponentFor(opp, { rating: oppSaved?.rating ?? undefined }) : undefined,
    oppTier: opp ? (oppSaved?.tier ?? opp.tier) as Tier : undefined,
    braboTier: season?.tierOf[OWN] as Tier | undefined,
    comeback: comebackOn(h, date),
    condition: squadCondition(h, date),
    respond: dressingRoom(past.at(-1))?.axis,
    lowLog: lowLogOn(save.lowLog, date) ? save.lowLog.axis : undefined,
    tieNote: await tieNoteOf(save, season, date, fixture, next, roster),
    nemesisNote: await nemesisNoteOf(save, date, fixture?.opp),
    rivalNote: opp && isMemoryRival(save, opp.id) ? callbackLine(rivalMemory(matches, opp.id)) : undefined,
    notices: save.notices?.length ? noticeLines((await db.fbMatches.bulkGet(save.notices.flatMap((x) => x.ids))).filter((m): m is StoredMatch => Boolean(m))) : undefined,
  };
}

async function pendingChange(save: FbSave): Promise<SeasonChange | undefined> {
  const done = (await db.fbSeasons.toArray()).filter((s) => s.final && s.id > (save.seenSeasonEnd ?? 0)).sort((a, b) => b.id - a.id)[0];
  if (!done) return undefined;
  const recent = (await db.fbMatches.orderBy('date').toArray()).filter((m) => m.season <= done.id).slice(-7);
  if (!recent.length) return undefined;
  return seasonChange(done, monthAverage(recent.map((m) => m.values))) ?? undefined;
}

export function useTonight(now = Date.now()): Tonight | null | undefined {
  const date = dayOfLogging(now);
  return useLiveQuery(() => loadTonight(date), [date]);
}

/** Every player at the club, academy and departed ones included. */
export const usePlayers = () => useLiveQuery(() => db.fbPlayers.toArray(), []);
export const usePlayer = (id: string | null) => useLiveQuery(async (): Promise<FbPlayer | null> => (id ? (await db.fbPlayers.get(id)) ?? null : null), [id]);

/** A player's attributes today, worked out live from the logs (null: nothing in its window yet). */
export async function loadPlayerRating(id: string) {
  const [save, p, squad] = [await db.fbSave.get('save'), await db.fbPlayers.get(id), await db.fbSquad.toArray()];
  if (!save || !p || p.realId) return null;
  const h = await loadHealth();
  const date = dayOfLogging(Date.now());
  const def = playersOn(h, date).find((d) => d.id === id) ?? { ...p, active: p.status !== 'left' };
  return { rating: ratingOf(playerCtx(h, save, squad), { ...def, signed: p.signed }, date, { base: p.base, weights: p.weights, bonus: dutyBonus(p) }), bedtime: save.bedtime };
}
export const usePlayerRating = (id: string | null) => useLiveQuery(async () => (id ? loadPlayerRating(id) : null), [id]);

/** The team sheet (spec §16): every squad player by unit with tonight's match rating, who starts, captains and set pieces. */
export interface SheetData {
  save: FbSave;
  capped: boolean;
  players: FbPlayer[];
  members: SquadMember[];
  xi: XiPlace[];
  captains: Partial<Record<Unit, string>>;
  setPiece?: string;
  /** Power's default pool: the latest session's exercises. */
  latest?: string[];
  /** The tree's hand on the rotation: open formations, unit captains, the rules. */
  rot: TreeRotation;
  /** Tonight's formation (the sheet's pick while it's open). */
  formation: Formation;
}
export async function loadSheet(date: DayKey): Promise<SheetData | null> {
  const save = await db.fbSave.get('save');
  if (!save) return null;
  const players = await db.fbPlayers.toArray();
  const roster = new Map(players.map((p) => [p.id, p]));
  const h = await loadHealth();
  const rot = rotationOf(save, await db.fbBundles.toArray());
  const youth = save.switch2a && date >= save.switch2a.on ? await db.fbSquad.toArray() : [];
  const o = nightOptsFor(save, roster, h, date, undefined, nightFor(h, date, powerOptsNow(save, await db.fbMatches.toArray())).values, rot, undefined, youth);
  const members = membersOf(roster, o.opts.places);
  return { save, capped: o.opts.places !== undefined, players, members, xi: sheetEleven(members, o.opts.sheet, o.opts.latest), captains: o.captains, setPiece: o.setPiece, latest: o.opts.latest, rot, formation: formationFor(save.sheet, rot) };
}
export function useSheet(now = Date.now()) {
  const date = dayOfLogging(now);
  return useLiveQuery(() => loadSheet(date), [date]);
}
/** The division we play in now, for the buy-back clause. */
/** The stage of Brabo's division (world 2 maps through stageOf): what the buy-back clause's wage units read. */
export const useBraboTier = () => useLiveQuery(async () => { const s = await db.fbSave.get('save'); const season = s ? await db.fbSeasons.get(s.season) : undefined; return stageIn(season, season?.tierOf[OWN] ?? lastDivision(season)); }, []);

/** Ids of the ground's built bundles (those with `done` set). Undefined while loading. */
export const useBuiltIds = () => useLiveQuery(async () => (await db.fbBundles.toArray()).filter((b) => b.done).map((b) => b.id), []);
