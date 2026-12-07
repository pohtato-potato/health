import type { Targets } from '../../domain/types';
import { fuelSpread } from '../../domain/nightOut';
import { fuelScore } from '../axes';
// The only writer of Football's tables. Kick-off reads Health once, plays, and stores the events.
import { bedOrder, fromBedOrder } from '../../domain/rings';
import { db } from '../../db/db';
import { addDays, dayOfLogging, daysBetween, weekday, type DayKey } from '../../domain/dates';
import { daysOf, leagueMatchdays, seasonLength, WINDOW_1, WINDOW_2, type DayPlan } from '../calendar';
import { matchIdFor, slotKey } from '../pace';
import { advance, penalties, redrawUp, type Bracket } from '../pyramid/cups';
import { clubById, LANDLORDS_2, rememberClubs } from '../data/load';
import { inventedName } from '../data/names';
import { WORLD, worldClub } from '../data/world';
import { cards, physio, redCardMod, rotationShape, usesRotation } from '../discipline';
import { playMatch, typicalFor, type MatchCtx, type MatchInput, type MatchPlan } from '../engine';
import { deskFold, type ClubWorld } from '../desk/fold';
import type { Effect } from '../desk/types';
import { PROJECTS, projectById } from '../content/projects';
import { staffById } from '../content/staff';
import { buildNight, buildPrice, buildShortfall } from '../build/build';
import { videoNight } from '../globe/video';
import { strongDay } from '../habitDay';
import { deskDayScore, diceFrozen } from './desk';
import { on2b, switchTo2b } from './switch2b';
import { on3a, switchTo3a } from './switch3a';
import { on4, switchTo4 } from './switch4';
import { markLegends4, pruneChat, reviewLeaders, story4Night } from './story4';
import type { ChatEvent } from '../story4/chat';
import { armbandOf } from '../story4/leaders';
import type { ChatLine } from '../story4/types';
import { atClub, loanPlayerId } from '../globe/loans';
import { loggedOn } from '../globe/duty';
import { mentorDay, refreshRealPlayers, refreshWeeklyLoans, retieRealPlayers, rollWorldLoans } from '../world/loans';
import { byClubRating, managerCheck, windowDay } from '../world/market';
import { bigMomentForMatch, bigMomentOn } from '../master/moments';
import { emptyMaster } from '../master/state';
import { applyMasterDay, closeMasterDay, forcedScore, formDelta } from '../master/apply';
import { pushStory, recordGoalStory, recordResultStory, STORIES_PER_DAY, story } from '../world/stories';
import { monthAwardsDay, seasonAwardsDay } from '../world/awards';
import { buildFront, buildRoundup } from '../world/desk';
import { prune } from '../world/retention';
import { giantKillers, seasonStories, type CupTie } from '../world/seasonStories';
import { seasonTurn } from '../world/time';
import { isScouted, pausedInput, readFor, readScouted, scoutLevel } from './paused';
import { pickOffer } from '../matchday';
import { CONT_NAME, CWC_DAYS, CWC_NAME, contPrize, koFromTable, newClubWorld, phaseTable, reachOf } from '../continental';
import { WORLD_CHAMPS_2 } from '../data/continental';
import { calledUp, EVENTS, NATIONS, nationBar, nextEvent, worldCupGroups, worldCupRun } from '../events';
import { opponentFor } from '../opponent';
import { simResult } from '../otherMatches';
import { afterMatch, isDerby, legendId, howText, migrateRivals, rivalTwist, twistOf, weakestAxis, type Meeting } from '../rivals';
import { hashSeed, rng, pick } from '../rng';
import { contractDay, keptOn, intake, newContract } from '../contracts';
import { nationId, YOUTH_POOL } from '../data/load';
import { crestStepFor, slotsOpen } from '../kits';
import { kitsBySeason, slotFor } from './kitWall';
import { BUNDLES, bundleDay, capacityOf, dayCounts, groundAbilities, homeGround, isOpen, TENANT_CAPACITY } from '../ground';
import { dodgyCollapse, incomeFor, KIT_SPONSOR_TECH, openOffers } from '../money';
import { HABITS, habitById, armbandHarmony, averageOf, momentsOf, TRAIT } from '../squad';
import { abilityFor, braboAbilities } from '../data/abilities';
import { standings, type Played, type Row } from '../table';
import { worldTurn } from '../pyramid/clubEvents';
import { applyMoves2, playoffPairs, seasonEnd2 } from '../pyramid/movement';
import { settle2, tableDrift } from '../pyramid/drift';
import { LEVEL_DAYS, placeBrabo, typicalNight, winRate, type LevelNight, type Placing, type SimClub } from '../pyramid/level';
import { rollOldSelves2, seatOldSelves } from '../pyramid/oldSelves';
import { POOL, PYRAMID, lastDivision, seasonMoneyScale, shapeOf, stageIn, stageOf, worldOf } from '../pyramid/shape';
import { AXES, type AxisValues, type CallPick, type Comp, type MatchEvents, type Mod, type Result, type Tier } from '../types';
import { axisInputFor, bestAxis, comebackOn, condCapFor, conditions, loadHealth, medItems, medsTaken, nightFor, powerRuleFor, previousSetupMs, type Health } from './gather';
import { backLine, cleanBill, dressingRoom, lowLogNight, lowLogOn, meetingDue, onInjuryList, typicalShape, type MedDay } from '../squadCare';
import { comebackLift } from '../comeback';
import { factsFor, matchLines, situationOf } from './lines';
import { newSeason2, OWN } from './season';
import { headOf, isKickedOff, waitingOf, withAdded, without, withWaiting } from './waiting';
import { needsFinished, refreshInput } from './dependents';
import { endedOf, type FbBundle, type FbClub, type FbNews, type FbSave, type FbSeason, type FbSquadRow, type PausedMatch, type PausedPrep, type StoredMatch } from './tables';
import { creditsFor } from '../players/credit';
import { linkedLogged } from '../players/youth';
import type { Ctx } from '../players/attributes';
import { formationFor } from '../tree/rotation';
import { awardCard, creditArrival, engineOf, healNow, rotationOf, rotationStaffEvents, staffAtWork, stageCapacity, treeAbilities, treeDay, treeLegends, treeMatch, treeSeasonEnd, type TreeCtx } from './tree';
import { cardEventsFor, cleanSheetCard, playerOfSeason } from '../tree/cardEvents';
import { staffLineFor, type StaffEvent } from '../tree/staffLines';
import { LEAGUE } from '../data/load';
import { motionById, seasonRules, sitCongress, solidarityMoney } from '../congress/congress';
import { CAST_IDS, bondDay, bondsOf, castById, closeResearch, emptyBonds, perkValue, perksHeld } from '../cast/bonds';
import { perksOfSave } from './cast';
import { opinionOf } from '../market/relations';
import { lapseLoanLeads, relationSourceOf } from './market';
import { academyIds, creditMatch, linkId, nightOptsFor, playerCtx, playersDay, rebuildPlayers, squadNight, type Roster } from './players';
import { signFreeAgents } from '../rotation/freeAgents';
import { habitPerson, loanOutIds } from '../world/former';
import { departureNews } from '../players/departures';
import { cleanSquadPicks, dropDepartedYouthLinks, switchTo2a } from './switch2a';
import type { XiPlace } from '../players/types';
import { recordScoutPeople } from './scouts';
import { scoutNight, seedScouts } from '../scouts/scouts';
import { lapseTalks, tappedTalksOn } from '../market/talks';
import { scoutWorld } from './fog';
import { nextLeagueTier } from './tonight';
import { chemistryAfter, moraleAfter, type Tactic } from '../rotation/night';
import { traitAbilities } from '../rotation/traits';
import { breakStarts, dutyStory, globeAfterPlayers, globeDay, outboundLoans, globeOf, globeMatch, globeNight, globeRules, globeSeasonEnd, isBreakDay, loanAbilities, restedForLeague, trialsOn } from './globe';
import { arrivalMoneyNews, arrivalOffers, startingBudget } from '../pyramid/redraw';
import { isWorld2Save, toWorld2 } from './toWorld2';
import { applyMatch, serveBans, worldMatch } from '../world/match';
import { estimatedBirth, peopleAt, personFromSnapshot, WorldPeople, xiOf } from '../world/people';
import { bandExpected, playerExpected, xiStrength } from '../world/strength';
import type { Person, Story, WorldMatch } from '../world/types';

export const CATCH_UP_CAP = 42;
/**
 * Competitions whose level matches go to penalties: the knockouts. The league (a level match is a draw, one point each),
 * friendlies and event nights never do; the group and league-phase nights of the world and continental cups are told
 * apart where it is used (a leg / a "league phase" round).
 */
export const penaltyComps: ReadonlySet<Comp> = new Set<Comp>(['bigcup', 'tiercup', 'playoff', 'worldcup', 'continental', 'clubworld']);
const resultOf = (s: [number, number], pens?: [number, number]): Result => (s[0] > s[1] || (pens && pens[0] > pens[1]) ? 'W' : s[0] < s[1] || (pens && pens[0] < pens[1]) ? 'L' : 'D');

export interface World {
  foldUntil?: DayKey;
  habitIndex?: Map<string, Set<DayKey>>;
  chatEvents?: ChatEvent[];
  recordingDay?: DayKey;
  /** Power rule 2: when Brabo's last match was set up in this run (epoch ms). */
  lastSetup?: number;
  /** League pace (O36): the match's place in its day; 0 is the one-a-day match. */
  slot: number;
  /** The chance (O40): a dry run collects each Brabo match's engine input here, by date. */
  probe?: { date: DayKey; input: MatchInput; comp?: Comp; oppId?: string; round?: string }[];
  bundles: Map<string, FbBundle>;
  squad: FbSquadRow[];
  save: FbSave;
  season: FbSeason;
  oldSeasons: FbSeason[];
  clubs: Map<string, FbClub>;
  matches: StoredMatch[];
  news: FbNews[];
  people: Map<string, Person>;
  worldMatches: WorldMatch[];
  stories: Story[];
  chat: ChatLine[];
  chatUsed: { id: string; date: DayKey }[];
  /** Additional match reports considered for the space left in the day's feed. */
  worldMatchReports?: Story[];
  /** Recent stored stories are read for editions without putting them back in the write queue. */
  worldDeskHistory?: { stories: Story[]; previousStart?: DayKey };
  staffEvents?: Record<DayKey, StaffEvent[]>;
  h: Health;
  past: StoredMatch[];
  used: { id: string; date: DayKey }[];
  roster: Roster;
  ctx: Ctx;
}

/** Plays every unplayed day up to and including `date`, in order. Days before `date` count as auto-played. */
export async function kickOff(date: DayKey): Promise<StoredMatch[]> {
  return playThrough(date, date);
}
/** The 4 am rule: plays every day before today's logging day that was never played. */
export async function playDue(now = Date.now()): Promise<StoredMatch[]> {
  const yesterday = addDays(dayOfLogging(now), -1);
  return playThrough(yesterday, null);
}

const USER_KEYS = ['buzz', 'matchSound', 'wcCountry', 'ownSponsor', 'captain', 'captains', 'captainWeek', 'slots', 'sponsorStyle', 'signed', 'awakeSeen', 'seenSeasonEnd', 'sheet', 'tactics', 'bedtime', 'treeUser', 'globeUser', 'around', 'desk', 'pace', 'ballot', 'castSeen'] as const satisfies readonly (keyof FbSave)[];
/**
 * Engine 2 arrives: rebuilds the players from history once (spec §16), crediting the stored matches and keeping only
 * youngsters tied to a real habit. Everything else in the save stays. Safe to call any time; it runs once.
 */
export async function upgradeSave(): Promise<boolean> {
  const save = await db.fbSave.get('save');
  if (!isWorld2Save(save) || save.engine === 2) return false;
  rememberClubs(await db.fbClubs.toArray());
  const until = save.lastPlayed ?? addDays(save.founded, -1);
  const r = rebuildPlayers(await loadHealth(), save, await db.fbSquad.toArray(), await db.fbMatches.orderBy('date').toArray(), until, (id) => clubById(id).name);
  return db.transaction('rw', [db.fbSave, db.fbMatches, db.fbNews, db.fbSquad, db.fbPlayers], async () => {
    const cur = await db.fbSave.get('save');
    if (!cur || cur.engine === 2) return false; // another tab upgraded first
    await db.fbSave.put({ ...cur, engine: 2, chem: r.chem, morale: r.morale });
    await db.fbPlayers.clear();
    if (r.players.length) await db.fbPlayers.bulkPut(r.players);
    if (r.matches.length) await db.fbMatches.bulkPut(r.matches);
    if (r.squad.length) await db.fbSquad.bulkPut(r.squad);
    if (r.news.length) await db.fbNews.bulkPut(r.news);
    return true;
  });
}

/** Old saves brought up to date on load, whether or not a match plays: the retired 4 am rival (decision C3). */
export async function migrateSave(): Promise<boolean> {
  return db.transaction('rw', [db.fbSave, db.fbMatches], async () => {
    const cur = await db.fbSave.get('save');
    if (!cur) return false;
    const rivals = migrateRivals(cur.rivals);
    // The world in fog (desk spec §4, 12.8 a): stamped once; the clubs met so far keep what they had.
    const fog = cur.fog ?? { since: cur.lastPlayed ?? cur.founded ?? '', old: [...(cur.met ?? [])] };
    // How each match ended: written once on the rows stored before `ended` existed (rows that have it are never touched).
    if (!cur.endedMigrated) await db.fbMatches.toCollection().modify((m) => { if (!m.ended) m.ended = endedOf(m); });
    if (rivals === cur.rivals && fog === cur.fog && cur.endedMigrated) return false;
    await db.fbSave.put({ ...cur, rivals, fog, endedMigrated: true });
    return true;
  });
}

/**
 * The chance (ledger O40, letter 1a): tonight's match exactly as the engine would set it up if the day closed now (the
 * night's values so far, the stack, captain, abilities, the plan, home or away, the opponent as it is), worked out by a
 * dry run of the days still to play. Nothing is written and no real dice are rolled: the dry run plays on copies, and
 * the input it returns is played out on its own fixed seeds (football/chance.ts). Undefined when there is no match.
 */
/** One Brabo match of tonight as the dry run set it up (a double-header night has two or more, in playing order). */
export interface TonightInput { input: MatchInput; comp?: Comp; oppId?: string; round?: string }
export async function tonightInput(date: DayKey, snapshot?: FbSave): Promise<{ date: DayKey; input: MatchInput; usual?: AxisValues; all: TonightInput[] } | undefined> {
  const save = snapshot ?? await db.fbSave.get('save');
  if (!isWorld2Save(save) || save.engine !== 2) return undefined;
  const from = save.lastPlayed ? addDays(save.lastPlayed, 1) : save.founded;
  // Today closed already (Close the day, before 4 am): Tonight shows the next match, so the chance is for that one.
  if (date < from && !waitingOf(save).some((p) => p.date === date)) date = from;
  const start = daysBetween(from, date) + 1 > CATCH_UP_CAP ? addDays(date, -(CATCH_UP_CAP - 1)) : from;
  const own = waitingOf(save).filter((p) => p.date === date);
  const w = await loadWorld(save, start < date ? start : date, own.length ? 'none' : 'all');
  // A usual night (the placing's level night): the median of the real nights in the 28 days up to yesterday.
  const usual = levelNightIn(w, addDays(date, -1))?.values;
  // Tonight's own fixture already set up and waiting (the day was closed): its chance is that match's, as it will play.
  if (own.length) {
    const all = own.map((p) => ({ input: pausedInput(isKickedOff(p) ? p : { ...p, input: refreshInput(w, p) }, save, { watch: false }), comp: p.prep.comp, oppId: p.prep.oppId, round: p.prep.round }));
    return { date, input: all[0].input, all, ...(usual ? { usual } : {}) };
  }
  w.probe = [];
  w.foldUntil = date;
  // Fold through the same match setup as "Close the day", including the opponent XI selected for each fixture.
  for (let d = start; d <= date; d = addDays(d, 1)) foldNight(w, d, d !== date);
  const all = w.probe.filter((x) => x.date === date).map(({ input, comp, oppId, round }) => ({ input, comp, oppId, round }));
  return all.length ? { date, input: all[0].input, all, ...(usual ? { usual } : {}) } : undefined;
}

/**
 * The input a waiting match will be finished with, as it stands now: the stored one once kicked off (it never changes
 * again), otherwise worked out again from the world (`refreshInput`). This is the chance on the waiting card and
 * before kick-off; Tonight's own chance is `tonightInput`'s, for tonight's fixture.
 */
export async function waitingInput(id: string): Promise<MatchInput | undefined> {
  const save = await db.fbSave.get('save');
  const p = isWorld2Save(save) && save.engine === 2 ? waitingOf(save).find((x) => x.id === id) : undefined;
  if (!save || !p) return undefined;
  const input = isKickedOff(p) ? p.input : refreshInput(await loadWorld(save, p.date, 'none'), p);
  return pausedInput({ ...p, input }, save, { watch: false });
}

/**
 * Ledger O40, once per save placed in world 2: money on arrival (the starting budget and sponsor offers) for a save
 * placed before it existed, and the weekly trial the move day skipped when the move was made on a trial day (its
 * trialists are only brought while they can still be tied). Marked on `redrawn`, so it never runs twice.
 */
export async function repairPlaced(today = dayOfLogging(Date.now())): Promise<boolean> {
  const save = await db.fbSave.get('save');
  const r = save?.redrawn;
  if (!isWorld2Save(save) || !r || r.converted || (r.budget !== undefined && r.trials)) return false;
  const w = await loadWorld(save, r.on, 'none');
  const fix: NonNullable<FbSave['redrawn']> = { ...r };
  if (r.budget === undefined) {
    const budget = startingBudget(r.division);
    w.save.budget = Math.round((w.save.budget + budget) * 1000) / 1000;
    if (!(w.save.offers ?? []).length) {
      const offers = arrivalOffers(w.save, r.division, r.on);
      w.save.offers = tappedTalksOn(w.save, today) ? offers.map((offer) => ({ ...offer, openedOn: today })) : offers;
    }
    fix.budget = budget;
    w.news.push(arrivalMoneyNews(r.on, budget, r.division));
  }
  if (!r.trials) {
    const hold = globeRules(w.save, w.bundles.values()).trials.hold;
    if (daysBetween(r.on, w.save.lastPlayed ?? r.on) < hold) w.save.globe = trialsOn(w, globeOf(w.save), r.on, w.save.season);
    fix.trials = true;
  }
  w.save.redrawn = fix;
  return db.transaction('rw', [db.fbSave, db.fbSquad, db.fbNews], async () => {
    const cur = await db.fbSave.get('save');
    if (!cur?.redrawn || cur.redrawn.budget !== r.budget || cur.redrawn.trials !== r.trials) return false; // another tab repaired first
    await db.fbSave.put({ ...cur, budget: w.save.budget, offers: w.save.offers, globe: w.save.globe, redrawn: fix });
    if (w.squad.length) await db.fbSquad.bulkPut(w.squad);
    if (w.news.length) await db.fbNews.bulkPut(w.news);
    return true;
  });
}

async function playThrough(until: DayKey, closed: DayKey | null, attempt = 0): Promise<StoredMatch[]> {
  await toWorld2(closed ?? addDays(until, 1));
  await upgradeSave();
  await migrateSave();
  await repairPlaced(closed ?? addDays(until, 1));
  const save = await db.fbSave.get('save');
  if (!isWorld2Save(save)) return [];
  const from = save.lastPlayed ? addDays(save.lastPlayed, 1) : save.founded;
  if (until < from) return [];
  let start = from;
  if (daysBetween(from, until) + 1 > CATCH_UP_CAP) start = addDays(until, -(CATCH_UP_CAP - 1));
  const w = await loadWorld(save, start);
  w.foldUntil = until;
  // Matches still waiting stay waiting; the night finishes one only when a later fixture needs its result (dependents.ts).
  creditArrivalIn(w);
  for (let d = start; d <= until; d = addDays(d, 1)) foldNight(w, d, d !== closed);
  w.save.lastPlayed = until;
  const started = waitingOf(save).map((p) => p.id);
  // Another tab played first, or the owner finished one of the waiting matches while the night played (its table row, morale
  // and money are in the stored world this copy would overwrite): then the night is played again from what is stored now.
  const ok = await saveWorld(w, save, (cur) => !(cur?.lastPlayed && cur.lastPlayed >= until)
    && started.every((id) => waitingOf(cur).some((p) => p.id === id))
    && (!w.save.switch2a || JSON.stringify(cur?.sheet) === JSON.stringify(save.sheet))
    && JSON.stringify(cur?.offers) === JSON.stringify(save.offers)
    && JSON.stringify(cur?.scouts) === JSON.stringify(save.scouts));
  if (!ok && attempt < 3) return playThrough(until, closed, attempt + 1);
  return ok ? w.matches : [];
}

export async function loadWorld(save: FbSave, start: DayKey, peopleScope: 'all' | 'roster' | 'none' = 'all'): Promise<World> {
  const stored = await db.fbClubs.toArray();
  rememberClubs(stored);
  const h = await loadHealth();
  const squad = await db.fbSquad.toArray();
  const roster: Roster = new Map((await db.fbPlayers.toArray()).map((p) => [p.id, p]));
  const season = (await db.fbSeasons.get(save.season))!;
  let switch3a = save.switch3a;
  if (switch3a && switch3a.season === undefined) {
    const on = switch3a.on;
    const origin = season.start <= on ? season
      : await db.fbSeasons.orderBy('id').reverse().filter((s) => s.start <= on).first();
    switch3a = { ...switch3a, season: origin?.id ?? season.id, seedDate: switch3a.seedDate ?? on };
  }
  // A waiting match keeps its frozen XI. Load the people who can gain stats when it finishes.
  const linked = peopleScope === 'roster' ? [...new Set([
    ...[...roster.values()].flatMap((p) => p.realId ? [p.realId] : []),
    ...(save.globe?.loans ?? []).filter((stay) => stay.world).map((stay) => stay.loan),
    ...waitingOf(save).flatMap((p) => p.prep.oppXi?.map(({ id }) => id) ?? []),
  ])] : [];
  const people = peopleScope === 'all' ? await db.fbPeople.toArray()
    : linked.length ? (await db.fbPeople.bulkGet(linked)).filter((p): p is Person => p !== undefined) : [];
  const worldDeskHistory = peopleScope === 'all' && switch3a ? {
    stories: await db.fbStories.where('date').between(addDays(start, -2), start, true, true).toArray(),
    previousStart: (await db.fbSeasons.get(season.id - 1))?.start,
  } : undefined;
  return {
    slot: 0, squad, roster, ctx: playerCtx(h, save, squad),
    bundles: new Map((await db.fbBundles.toArray()).map((b) => [b.id, b])),
    // The desk is copied: the fold writes `deal-fell` into its spends, and the snapshot the save compares against must stay as read.
    save: { ...save, ...(switch3a ? { switch3a } : {}), rivals: migrateRivals(save.rivals), ...(save.desk ? { desk: structuredClone(save.desk) } : {}) }, season, oldSeasons: [], clubs: new Map(stored.map((c) => [c.id, c])),
    matches: [], news: [], h, past: await db.fbMatches.orderBy('date').toArray(),
    people: new WorldPeople(people),
    worldMatches: [], stories: [], worldDeskHistory,
    chat: [],
    chatUsed: (await db.fbChat.where('date').aboveOrEqual(addDays(start, -31)).toArray())
      .map(({ lineId, date }) => ({ id: lineId, date })),
    used: (await db.fbNews.where('date').aboveOrEqual(addDays(start, -31)).toArray()).filter((n) => n.lineId).map((n) => ({ id: n.lineId!, date: n.date })),
  };
}

/**
 * What the owner did to the waiting list and the notices while the night played wins over the night's copy: a match
 * already finished (or let go) meanwhile is not put back, and the calls, half-time and kick-off made on a match are kept.
 * The night's new matches stay.
 */
function mergeOwnerChanges(next: FbSave, snap: FbSave, cur: FbSave) {
  const was = new Set(waitingOf(snap).map((p) => p.id));
  const now = new Map(waitingOf(cur).map((p) => [p.id, p]));
  const merged = waitingOf(next).flatMap((q): PausedMatch[] => {
    const c = now.get(q.id);
    if (!c) return was.has(q.id) ? [] : [q];
    if (c.kicked) return [c];
    const r: PausedMatch = { ...q, picks: c.picks };
    if (c.half2) r.half2 = c.half2; else delete r.half2;
    if (c.halfSeen) r.halfSeen = true;
    return [r];
  });
  setWaiting({ save: next }, merged);
  // Notices: the owner's clearing wins; the ones this night added stay.
  const had = (snap.notices ?? []).map((x) => JSON.stringify(x));
  const added = (next.notices ?? []).filter((x) => !had.includes(JSON.stringify(x)));
  const notices = [...(cur.notices ?? []), ...added];
  if (notices.length) next.notices = notices; else delete next.notices;
}

/** The `deal-fell` effects the fold added to the desk's spends (by spend id), against the desk as it was read. */
function fallenDeals(now: FbSave['desk'], was: FbSave['desk']): { id: string; e: Extract<Effect, { kind: 'deal-fell' }> }[] {
  const fell = (s: { effects: Effect[] }) => s.effects.filter((x): x is Extract<Effect, { kind: 'deal-fell' }> => x.kind === 'deal-fell');
  return (now?.spends ?? []).flatMap((s) => {
    const old = was?.spends.find((x) => x.id === s.id);
    return fell(s).filter((e) => !old || !fell(old).some((o) => o.talk === e.talk && o.n === e.n)).map((e) => ({ id: s.id, e }));
  });
}

/** Writes the world back, unless `ok` says another tab got there first. */
export async function saveWorld(w: World, save: FbSave, ok: (cur: FbSave | undefined) => boolean): Promise<boolean> {
  const tables = [
    db.fbSave, db.fbSeasons, db.fbClubs, db.fbMatches, db.fbNews, db.fbSquad, db.fbBundles, db.fbPlayers,
    db.fbPeople, db.fbWorldMatches, db.fbStories, db.fbChat,
  ];
  return db.transaction('rw', tables, async () => {
    const cur = await db.fbSave.get('save');
    if (!ok(cur) || cur?.loanOutRevision !== save.loanOutRevision) return false;
    // An import or an undo landed while the days played: play them again from the stored save so the chapter survives.
    if (cur && (cur.master?.chapter !== save.master?.chapter || JSON.stringify(cur.master?.lastImport) !== JSON.stringify(save.master?.lastImport))) return false;
    // "Not now" on the big-moment card while the days played stays cleared, unless the fold set a new one.
    if (cur && save.master?.bigMoment && !cur.master?.bigMoment && w.save.master?.bigMoment
      && JSON.stringify(w.save.master.bigMoment) === JSON.stringify(save.master.bigMoment)) {
      const { bigMoment: _cleared, ...kept } = w.save.master;
      w.save.master = kept;
    }
    // Re-fold with any reply or opened lead recorded while the night played.
    if (JSON.stringify(cur?.talks) !== JSON.stringify(save.talks)
      || JSON.stringify(cur?.loanTalks) !== JSON.stringify(save.loanTalks)
      || JSON.stringify(cur?.loanLeadStatus) !== JSON.stringify(save.loanLeadStatus)) return false;
    // A cup run or completed tech can pay into the same research and budget while the night plays.
    if (cur && (cur.budget !== save.budget || JSON.stringify(cur.tree) !== JSON.stringify(save.tree))) return false;
    if (w.save.treeUser?.opened !== save.treeUser?.opened && JSON.stringify(cur?.treeUser) !== JSON.stringify(save.treeUser)) return false;
    // Replay the switch if the owner edited the sheet or armband while their new squad was being picked.
    if (!save.switch2a && w.save.switch2a && cur &&
      (cur.captain !== save.captain || JSON.stringify(cur.sheet) !== JSON.stringify(save.sheet)
        || JSON.stringify(cur.desk) !== JSON.stringify(save.desk) || JSON.stringify(cur.treeUser) !== JSON.stringify(save.treeUser))) return false;
    if (cur && JSON.stringify(cur.builds) !== JSON.stringify(save.builds)) {
      // Re-fold the night with the latest queue. Match finishes don't run the build queue.
      if (w.save.lastPlayed !== save.lastPlayed) return false;
      w.save.builds = cur.builds;
    }
    // A match can finish while another tab folds the night. Keep its newer reports.
    if (cur?.videoLog && w.save.videoLog === save.videoLog) w.save.videoLog = cur.videoLog;
    if (cur?.worldDesk && w.save.worldDesk === save.worldDesk) w.save.worldDesk = cur.worldDesk;
    else if (cur?.worldDesk && w.save.worldDesk) {
      for (const key of ['dotSeen', 'dotToday'] as const) {
        const latest = cur.worldDesk[key];
        if (latest && (!w.save.worldDesk[key] || latest > w.save.worldDesk[key]!)) w.save.worldDesk[key] = latest;
      }
    }
    // What the fold wrote into the desk's log (a fallen deal) is kept even when the owner's desk wins below.
    const fell = fallenDeals(w.save.desk, save.desk);
    // Re-fold a card grant against any concurrent tree tap so duplicate research uses the current album.
    if (cur && w.news.some((n) => n.id.startsWith(`${n.date}:card:`)) &&
        JSON.stringify(cur.treeUser) !== JSON.stringify(save.treeUser)) return false;
    // Settings the player changed while the days were playing win over the copy read at the start.
    if (cur) for (const k of USER_KEYS) if (JSON.stringify(cur[k]) !== JSON.stringify(save[k])) (w.save as unknown as Record<string, unknown>)[k] = cur[k];
    if (cur) mergeOwnerChanges(w.save, save, cur);
    saveStaffReports(w, cur?.pendingStaffEvents);
    // A write that never played a night must keep assignments and reports already on the phone.
    if (cur && w.save.scouts === save.scouts) w.save.scouts = cur.scouts;
    if (cur && w.save.scoutLog === save.scoutLog) w.save.scoutLog = cur.scoutLog;
    if (cur && w.save.offers === save.offers) w.save.offers = cur.offers;
    if (fell.length && w.save.desk) {
      const has = (s: { effects: Effect[] }, e: { talk: string; n: number }) => s.effects.some((x) => x.kind === 'deal-fell' && x.talk === e.talk && x.n === e.n);
      w.save.desk = { ...w.save.desk, spends: w.save.desk.spends.map((s) => { const add = fell.filter((f) => f.id === s.id && !has(s, f.e)).map((f) => f.e); return add.length ? { ...s, effects: [...s.effects, ...add] } : s; }) };
    }
    await db.fbSave.put(w.save);
    await db.fbSeasons.bulkPut([...w.oldSeasons, w.season]);
    await db.fbClubs.bulkPut([...w.clubs.values()]);
    rememberClubs([...w.clubs.values()]);
    if (w.matches.length) await db.fbMatches.bulkPut(w.matches);
    if (w.roster.size) await db.fbPlayers.bulkPut([...w.roster.values()]);
    if (w.news.length) await db.fbNews.bulkPut(w.news);
    const people = w.people instanceof WorldPeople ? w.people.changed() : [...w.people.values()];
    if (people.length) await db.fbPeople.bulkPut(people);
    if (w.worldMatches.length) await db.fbWorldMatches.bulkPut(w.worldMatches);
    if (w.stories.length) await db.fbStories.bulkPut(w.stories);
    if (w.chat.length) await db.fbChat.bulkPut(w.chat);
    if (w.squad.length) {
      // A trialist tied (or let go) by a tap while the days played keeps the tap.
      const now = new Map((await db.fbSquad.toArray()).map((y) => [y.id, y]));
      await db.fbSquad.bulkPut(w.squad.map((y) => { const c = now.get(y.id); return y.status === 'trial' && c && c.status !== 'trial' ? c : y; }));
    }
    if (w.bundles.size) await db.fbBundles.bulkPut([...w.bundles.values()]);
    if (w.oldSeasons.length && on3a(w.save, w.season.start)) await prune({ season: w.season.id });
    if (w.oldSeasons.length && on4(w.save, w.season.start)) await pruneChat(w.season.id);
    return true;
  });
}

// ---- The matches that wait for you (football revamp part 1, section 1) ----
/**
 * Finishes the waiting match and stores it like any other: with the owner's calls made so far (a watched match ends
 * with all of them made) and the assistant taking the best odds on any call left. Skip in the live screen and
 * the morning parcel's Skip both mark it seen (`how: 'skipped'`); `how` is also stored on the match as `ended`.
 */
export async function finishPaused(o: { how: 'watched' | 'skipped' | 'assistant'; id?: string }, attempt = 0): Promise<StoredMatch | undefined> {
  await upgradeSave();
  const save = await db.fbSave.get('save');
  const p = o.id ? waitingOf(save).find((x) => x.id === o.id) : headOf(save);
  if (!isWorld2Save(save) || !p) return o.id ? db.fbMatches.get(o.id) : undefined; // already finished: the stored match, nothing written
  const w = await loadWorld(save, p.date, 'roster');
  const m = finishPausedIn(w, o.how, p.id);
  const ok = await saveWorld(w, save, (cur) => sameWaitingWorld(save, cur));
  if (!ok && attempt < 3) return finishPaused({ ...o, id: p.id }, attempt + 1);
  return ok ? m : (await db.fbMatches.get(p.id));
}
/**
 * Kick-off: the waiting match's input is worked out again from the world as it is now and written into the list, and the
 * match is marked kicked off. From then on neither the live screen nor the finish refreshes it, so the match that is
 * watched is the match that is stored.
 */
export async function startWatching(id: string): Promise<PausedMatch | undefined> {
  await upgradeSave();
  const save = await db.fbSave.get('save');
  const p = save && waitingOf(save).find((x) => x.id === id);
  if (!isWorld2Save(save) || !p) return undefined;
  if (isKickedOff(p)) return p;
  const input = refreshInput(await loadWorld(save, p.date, 'none'), p);
  return db.transaction('rw', db.fbSave, async () => {
    const cur = await db.fbSave.get('save');
    const list = waitingOf(cur);
    const at = list.findIndex((x) => x.id === id);
    if (!cur || at < 0) return undefined;
    if (isKickedOff(list[at])) return list[at];
    const q: PausedMatch = { ...list[at], input, kicked: true };
    await db.fbSave.put(withWaiting(cur, list.map((x, i) => (i === at ? q : x))));
    return q;
  });
}
/** Finishes several waiting matches in one loaded world, in the order given, with one save (the stored matches, in that order). */
export async function finishManyPaused(ids: string[], how: 'watched' | 'skipped' | 'assistant', attempt = 0): Promise<StoredMatch[]> {
  await upgradeSave();
  const save = await db.fbSave.get('save');
  const mine = save ? waitingOf(save).filter((p) => ids.includes(p.id)) : [];
  if (!isWorld2Save(save) || !mine.length) return [];
  const w = await loadWorld(save, mine[0].date, 'roster');
  const out = mine.map((p) => finishPausedIn(w, how, p.id)).filter((m): m is StoredMatch => Boolean(m));
  const ok = await saveWorld(w, save, (cur) => sameWaitingWorld(save, cur));
  if (!ok && attempt < 3) return finishManyPaused(ids, how, attempt + 1);
  return ok ? out : [];
}

/** A different finish or a new night can move the roster and album before this finish is saved. */
function sameWaitingWorld(save: FbSave, current: FbSave | undefined): boolean {
  const waiting = waitingOf(current);
  return current?.lastPlayed === save.lastPlayed && waitingOf(save).every((p) => waiting.some((q) => q.id === p.id));
}
/** Stores a call or the half-time plan as the owner makes it, so leaving mid-match resumes at the same point. */
export async function recordLive(change: { pick?: CallPick; half2?: Tactic | null; halfSeen?: boolean }, id?: string): Promise<void> {
  await db.transaction('rw', db.fbSave, async () => {
    const save = await db.fbSave.get('save');
    const list = waitingOf(save);
    const at = id ? list.findIndex((x) => x.id === id) : 0;
    if (!save || at < 0 || !list[at]) return;
    const p = { ...list[at] };
    if (change.pick) p.picks = [...p.picks, change.pick];
    if (change.half2 !== undefined) { if (change.half2) p.half2 = change.half2; else delete p.half2; }
    if (change.halfSeen) p.halfSeen = true;
    await db.fbSave.put(withWaiting(save, list.map((x, i) => (i === at ? p : x)))); // in place: the order never changes under the live screen
  });
}

/** Writes the list into the world's save in place (the night's code holds `w.save`), dropping a legacy `paused`. */
function setWaiting(w: Pick<World, 'save'>, list: PausedMatch[]) {
  w.save.waiting = list.length ? list : undefined;
  delete w.save.paused;
  if (!w.save.waiting) delete w.save.waiting;
}

function finishPausedIn(w: World, how: 'watched' | 'skipped' | 'assistant', id?: string): StoredMatch | undefined {
  const list = waitingOf(w.save);
  const p = id ? list.find((x) => x.id === id) : list[0];
  if (!p) return undefined;
  setWaiting(w, without(list, p.id));
  const { comp, leg, round } = p.prep;
  const league = comp === 'league';
  // The habit part stays as set at 4 am; what earlier results moved (chemistry, morale, the dressing room) is worked out again now.
  // A match whose kick-off was pressed (or that has calls) plays with the input the owner watched; the rest are refreshed now.
  const input = pausedInput(isKickedOff(p) ? p : { ...p, input: refreshInput(w, p) }, w.save, { watch: false });
  const events = playMatch(input);
  let pens: [number, number] | undefined;
  if (events.score[0] === events.score[1] && penaltyComps.has(comp) && !(comp === 'worldcup' && leg) && !(comp === 'continental' && round?.includes('league phase'))) pens = penalties(p.prep.values.Routine * 5, input.opp.rating, rng(hashSeed(String(input.seed), 'pens')));
  const m = braboTail(w, p.date, p.prep, events, league ? input.plan : undefined, p.half2, league ? readFor(p, w.save).line : undefined, leg, pens);
  const last = w.matches[w.matches.length - 1];
  if (p.setupAt != null) last.setupAt = p.setupAt;
  last.ended = how;
  if (how !== 'assistant') last.watched = true; // seen by the owner (skipped or watched)
  settle(w, p, m);
  const stored = w.matches[w.matches.length - 1];
  // A match that waited is stored now, not on its night: the run, slump and final checks belong to this moment.
  const moment = bigMomentForMatch(w, stored);
  if (moment) w.save.master = { ...(w.save.master ?? emptyMaster()), bigMoment: moment };
  if (on2b(w.save, p.date)) staffEventsOn(w, p.date);
  // The matches still waiting are worked out again from what this result moved, so the screens show what will be used.
  const rest = waitingOf(w.save);
  if (rest.length) setWaiting(w, rest.map((q) => { if (isKickedOff(q)) return q; const input = refreshInput(w, q); return input === q.input ? q : { ...q, input }; }));
  return stored;
}

/**
 * What a finished Brabo match moves in its competition, applied now and never before (the table, the bracket, the
 * continental run, the play-off). `m` is as stored: the score home first.
 */
function settle(w: World, p: PausedMatch, m: StoredMatch) {
  const { comp, home, away, round, braboTier } = p.prep;
  const tier = w.season.id === p.season ? w.season : w.oldSeasons.find((x) => x.id === p.season);
  if (!tier) return;
  if (comp === 'league') { tier.results[braboTier].push({ home, away, score: m.score, matchId: m.id }); return; }
  if (tier !== w.season) return;
  const res = { [`${home}-${away}`]: { score: m.score, pens: m.pens } };
  const open = (b: Bracket) => b.rounds.findIndex((r) => r.ties.some((t) => t.home === home && t.away === away && !t.winner));
  if (comp === 'bigcup' || comp === 'tiercup') {
    const b = comp === 'bigcup' ? tier.bigcup : Object.values(tier.tiercups).find((x) => open(x) >= 0);
    const ri = b ? open(b) : -1;
    if (!b || ri < 0) return;
    const next = afterAdvance(w, advance(b, ri, res), ri);
    if (comp === 'bigcup') tier.bigcup = next; else tier.tiercups[next.id] = next;
    if (on3a(w.save, p.date)) for (const g of giantKillers([{ matchId: m.id, home, away, score: m.score, pens: m.pens, spoils: m.id }], w.season.tierOf, p.date)) pushStory(w, g);
  } else if (comp === 'continental') {
    const c = tier.continental;
    if (!c) return;
    const phase = round?.match(/league phase (\d+) of 8/);
    if (phase) {
      const n = Number(phase[1]);
      c.results[n - 1] = [...(c.results[n - 1] ?? []), { home, away, score: m.score }];
      if (n === 8) contPhaseEnd(w, p.date);
    } else if (c.ko && open(c.ko) >= 0) {
      c.ko = advance(c.ko, open(c.ko), res);
      contKoDone(w, p.date);
    }
  } else if (comp === 'playoff') {
    const side = resultOf(m.score, m.pens) === 'L' ? away : home;
    for (const t of Object.keys(tier.playoffs).map(Number) as Tier[]) {
      const po = tier.playoffs[t];
      if (!po) continue;
      const k = po.semis.findIndex(([h, a]) => h === home && a === away);
      if (k >= 0 && po.semiWinners && !po.semiWinners[k]) {
        po.semiWinners[k] = side;
        if (po.semiWinners.every(Boolean)) po.final = [po.semiWinners[0], po.semiWinners[1]];
      } else if (po.final && po.final[0] === home && po.final[1] === away && !po.winner) po.winner = side;
    }
  }
}
/** A cup round is complete: the world-2 Big Cup draws its next round "up". */
function afterAdvance(w: World, b: Bracket, ri: number): Bracket {
  return b.id === 'bigcup' ? redrawUp(b, ri + 1, (id) => w.season.tierOf[id] ?? POOL, rng(hashSeed('bigcup-draw', String(w.season.id), String(ri + 1))), OWN) : b;
}
/** The assistant finishes these waiting matches because tonight cannot go on without their results, and Tonight says so. */
function assist(w: World, ids: string[]) {
  const done: string[] = [];
  for (const id of ids) if (finishPausedIn(w, 'assistant', id)) done.push(id);
  if (done.length) w.save.notices = [...(w.save.notices ?? []), { kind: 'assistant-finished', ids: done }];
}
/** Every match waiting from this season: the league or the season is ending and needs them all. */
const assistAll = (w: World) => assist(w, waitingOf(w.save).filter((p) => p.season === w.season.id).map((p) => p.id));
/** Comps whose Brabo match waits to be watched. Event nights (the World Cup, the Club World Cup, Old Selves…) play on the spot. */
const WAITS: ReadonlySet<Comp> = new Set<Comp>(['league', 'bigcup', 'tiercup', 'continental', 'playoff', 'friendly']);

/** The club's own rating, without any storymaster form move: a Brabo match never sees one. */
const baseRating = (w: World, id: string) => w.clubs.get(id)?.rating ?? clubById(id).rating ?? 50;
const rating = (w: World, id: string) => baseRating(w, id) + formDelta(w, id, w.recordingDay ?? '');
/** The XI average expected for this club, on the player scale (the band's midpoint, or the club's own rating). */
function expectedRating(w: World, clubId: string, base: number): number {
  const tier = w.season.tierOf[clubId];
  return playerExpected(tier && tier < POOL ? bandExpected(tier) : base);
}

function matchXi(w: World, clubId: string, date: DayKey, form = true): Person[] {
  const squad = [...peopleAt(w.people, clubId)];
  const xi = xiOf(squad, clubId);
  if (!squad.length || xi.length === 11) return xi;

  // Keep emergency academy players in the world so their appearances, goals and cards are recorded.
  const club = clubById(clubId);
  const floor = WORLD.bands[w.season.tierOf[clubId]]?.[0] ?? Math.max(1, (form ? rating(w, clubId) : baseRating(w, clubId)) - 8);
  const origin = w.save.switch3a;
  const ageOffset = Math.floor((w.season.id - (origin?.season ?? w.season.id)) / 2);
  const born = estimatedBirth(origin?.seedDate ?? origin?.on ?? date, 17 - ageOffset);
  let n = 0;
  while (xi.length < 11) {
    const id = `reserve:${clubId}:${n++}`;
    if (w.people.has(id)) continue;
    const youth = personFromSnapshot({
      name: inventedName(club.country ?? '', rng(hashSeed('match-intake', id))),
      nation: club.country ?? '', position: xi.length ? 'DF' : 'GK', born, rating: floor, potential: Math.min(100, floor + 5), invented: true,
    }, id, 'youth', clubId, date);
    w.people.set(id, youth);
    squad.push(youth);
    xi.push(youth);
  }
  return xiOf(squad, clubId);
}

/** A knockout opponent's next game can show that Brabo were eliminated in their tie. */
function knockoutSpoils(w: World, comp: Comp, home: string, away: string): string | undefined {
  const relevant = [...w.past, ...w.matches].filter((m) => m.season === w.season.id && m.comp === comp
    && m.result === 'L' && (m.opp === home || m.opp === away));
  return (relevant.findLast((m) => !m.watched) ?? relevant.at(-1))?.id;
}

function otherResult(w: World, date: DayKey, comp: Comp, home: string, away: string, detail = '', neutral = false, knockout = false): [number, number] {
  const homeRating = rating(w, home), awayRating = rating(w, away);
  const homeAdv = neutral ? 0 : 3;
  const forced = forcedScore(w, date, comp, home, away);
  if (!on3a(w.save, date)) {
    if (forced) return forced;
    const seed = detail ? `${date}:${detail}` : date;
    return simResult({ rating: homeRating }, { rating: awayRating }, rng(hashSeed(seed, home, away, ...slotKey(w.slot))), homeAdv);
  }

  const season = w.season.id;
  const id = `${season}:${date}:${comp}:${home}:${away}:${w.slot}${detail ? `:${detail}` : ''}`;
  const xiH = matchXi(w, home, date), xiA = matchXi(w, away, date);
  const h = xiStrength(homeRating, expectedRating(w, home, homeRating), xiH);
  const a = xiStrength(awayRating, expectedRating(w, away, awayRating), xiA);
  const score = forced ?? simResult({ rating: h }, { rating: a }, rng(hashSeed('world', id, 'score')), homeAdv);
  const match = worldMatch({ id, season, day: w.save.day, comp, home, away, score, xiH, xiA, seed: hashSeed('world', id) });
  const goals = applyMatch(w.people, match, xiH, xiA);
  w.worldMatches.push(match);
  const storyMatch = { ...match, spoils: knockout ? knockoutSpoils(w, comp, home, away) : undefined };
  const reports = w.worldMatchReports;
  const margin = score[0] - score[1];
  const { tierOf } = w.season;
  const tierGap = (tierOf[home] ?? 0) - (tierOf[away] ?? 0);
  const tierUpset = margin * tierGap > 0 && Math.abs(tierGap) >= 2;
  const nearby = [tierOf[home], tierOf[away]].some((tier) => tier === tierOf[OWN] || tier === 1);
  const reportedResult = recordResultStory(w, date, storyMatch, homeRating, awayRating, tierUpset);
  // A tied cup score does not tell us who went through.
  if (reports && !reportedResult && (comp === 'league' || margin !== 0) && (nearby || tierUpset || Math.abs(margin) >= 3)) {
    reports.push(story(date, { kind: 'result', matchId: id, home, away, score, upset: tierUpset }, {
      weight: Math.min(100, (tierUpset ? 70 : 30) + Math.min(Math.abs(margin), 5) * 10),
      subjects: { clubs: [home, away], people: [], habits: [] }, spoils: storyMatch.spoils,
    }));
  }
  for (const [id, count] of goals) {
    const p = w.people.get(id);
    if (!p?.clubId) continue;
    const reportedGoal = recordGoalStory(w, date, storyMatch, { id, clubId: p.clubId, habitId: p.habitId, careerGoals: p.total.goals }, count);
    if (reports && !reportedGoal && p.habitId && (p.clubId === home || p.clubId === away)) {
      reports.push(story(date, { kind: 'goals', personId: id, clubId: p.clubId, matchId: match.id, count }, {
        weight: Math.min(100, 50 + count * 10), subjects: { clubs: [p.clubId], people: [id], habits: [p.habitId] }, spoils: storyMatch.spoils,
      }));
    }
  }
  return score;
}
/** A seed's day part: the date itself for the one-a-day match, the date and its slot for the extra matchdays. */
const sd = (w: World, date: DayKey) => (w.slot ? `${date}#${w.slot}` : date);

function playDay(w: World, date: DayKey, auto: boolean) {
  const { save } = w;
  // The last season day was played on an earlier date and its matches waited: the assistant finishes any still unwatched,
  // then the season ends, and this date plays on into whatever follows (the season's event).
  if (save.seasonOver) {
    if (save.seasonOver >= date) return;
    delete save.seasonOver;
    endSeason2(w, date);
  }
  if (save.phase === 'event') return playEventDay(w, date, auto);
  if (isBreakDay(save, date, w.season.noBreaks)) return; // an international break: no matches, the season day waits
  const wv = worldOf(w.season);
  const plan = daysOf(wv)[save.day - 1];
  w.season.dates[save.day] = date;
  // A waiting result tonight cannot go on without is finished by the assistant first, and Tonight says so.
  assist(w, needsFinished(w, date, plan));
  const worldActive = on3a(save, date);
  if (worldActive) {
    const window = [WINDOW_1, WINDOW_2].find((days) => days.includes(save.day));
    if (window) worldWindowDay(w, date, window);
  }
  const braboTier = w.season.tierOf[OWN];
  const mine: { comp: Comp; round?: string; home: string; away: string; neutral?: boolean; onWin?: (s: [number, number], p?: [number, number]) => void }[] = [];
  if (plan.kind === 'league') {
    for (const t of shapeOf(w.season).divisions) for (const [h, a] of w.season.fixtures[t][plan.matchday! - 1]) {
      if (h === OWN || a === OWN) mine.push({ comp: 'league', round: `Matchday ${plan.matchday}`, home: h, away: a });
      else w.season.results[t].push({ home: h, away: a, score: otherResult(w, date, 'league', h, a) });
    }
    // Every Brabo match waits to be watched; only a later fixture that needs its result finishes it (dependents.ts).
    for (const m of mine) {
      const s = braboMaybe(w, date, plan, m.comp, m.home, m.away, auto, m.round, undefined, false, true);
      if (s) w.season.results[braboTier].push({ home: m.home, away: m.away, score: s.score, matchId: s.id });
    }
    if (worldActive) checkWorldManagers(w, date, plan.matchday!);
    if (plan.cont) continentalNight(w, date, plan, auto, mine.length);
    // World 2: a Big Cup round on a league night is the double-header's second match.
    if (plan.cup) cupRounds(w, date, plan, auto, [[w.season.bigcup, (b) => (w.season.bigcup = b), 'bigcup']], mine.length);
  } else if (plan.kind === 'bigcup' || plan.kind === 'tiercup' || plan.kind === 'finals1' || plan.kind === 'finals2') {
    const brackets: [Bracket, (b: Bracket) => void, Comp][] = [];
    if (plan.kind === 'bigcup' || plan.kind === 'finals1') brackets.push([w.season.bigcup, (b) => (w.season.bigcup = b), 'bigcup']);
    if (plan.kind === 'tiercup' || plan.kind === 'finals2') for (const id of Object.keys(w.season.tiercups)) brackets.push([w.season.tiercups[id], (b) => (w.season.tiercups[id] = b), 'tiercup']);
    let played = cupRounds(w, date, plan, auto, brackets, 0);
    if (plan.kind === 'finals1') played += playoffSemis(w, date, plan, auto, played);
    if (plan.kind === 'finals2') played += playoffFinals(w, date, plan, auto, played);
    if (!played) friendly(w, date, plan, auto);
  }
  dutyStory(w, date);
  save.day++;
  if (save.day > seasonLength(wv)) closeSeason(w, date);
}
/**
 * The last season day has been played. Its matches wait to be watched like any other, so with any of this season's still
 * waiting the season ends at the next fold instead (`seasonOver`); with none, it ends now.
 */
function closeSeason(w: World, date: DayKey) {
  if (waitingOf(w.save).some((p) => p.season === w.season.id)) w.save.seasonOver = date;
  else endSeason2(w, date);
}


/** The rounds of these brackets that fall on tonight's season day, in order. Returns Brabo's matches played. */
function cupRounds(w: World, date: DayKey, plan: DayPlan, auto: boolean, brackets: [Bracket, (b: Bracket) => void, Comp][], before: number): number {
  let played = before;
  {
    for (const [b0, set, comp] of brackets) {
      let b = b0;
      for (let ri = 0; ri < b.rounds.length; ri++) {
        if (b.rounds[ri].day !== plan.day) continue;
        const res: Record<string, { score: [number, number]; pens?: [number, number] }> = {};
        const ties: CupTie[] = [];
        for (const t of b.rounds[ri].ties) {
          if (!t.away || t.winner) continue;
          const neutral = b.rounds[ri].name === 'Final';
          let score: [number, number], pens: [number, number] | undefined;
          let matchId = `${w.season.id}:${date}:${comp}:${t.home}:${t.away}`, spoils: string | undefined;
          if (t.home === OWN || t.away === OWN) {
            const m = braboW(w, date, plan, comp, t.home, t.away, auto, `${b.name}, ${b.rounds[ri].name}`, ++played as 1 | 2, neutral);
            if (!m) continue; // waiting: the tie is decided when the match is finished (settle)
            score = m.score; pens = m.pens;
            matchId = spoils = m.id;
          } else {
            score = otherResult(w, date, comp, t.home, t.away, `${b.id}:${ri}`, neutral, true);
            spoils = knockoutSpoils(w, comp, t.home, t.away);
            if (score[0] === score[1]) pens = penalties(rating(w, t.home), rating(w, t.away), rng(hashSeed(sd(w, date), 'pens', t.home, t.away)));
          }
          res[`${t.home}-${t.away}`] = { score, pens };
          ties.push({ matchId, home: t.home, away: t.away, score, pens, spoils });
        }
        if (on3a(w.save, date)) for (const g of giantKillers(ties, w.season.tierOf, date)) pushStory(w, g);
        // World 2 (league spec §6): each Big Cup round is drawn "up" once the one before it is complete.
        b = afterAdvance(w, advance(b, ri, res), ri);
        // Brabo's tie in the next round of this very night needs this result now: the assistant finishes it.
        if (b.rounds[ri + 1]?.day === plan.day && waitingOf(w.save).some((p) => p.date === date && p.prep.comp === comp)) {
          set(b);
          assist(w, waitingOf(w.save).filter((p) => p.date === date && p.prep.comp === comp).map((p) => p.id));
          b = comp === 'bigcup' ? w.season.bigcup : w.season.tiercups[b.id] ?? b;
        }
      }
      set(b);
    }
  }
  return played - before;
}

function tablesNow(w: World, chronological = false): Record<Tier, Row[]> {
  const out = {} as Record<Tier, Row[]>;
  for (const t of shapeOf(w.season).divisions) {
    let results = w.season.results[t];
    if (chronological) {
      // Brabo's results enter the table when finished, which can differ from fixture order.
      const played = new Map(results.map((m) => [`${m.home}:${m.away}`, m]));
      results = w.season.fixtures[t].flatMap((round) => round.flatMap(([home, away]) => {
        const result = played.get(`${home}:${away}`);
        return result ? [result] : [];
      }));
    }
    out[t] = standings(results, Object.keys(w.season.tierOf).filter((id) => w.season.tierOf[id] === t), w.season.deductions, rulesOf(w).awayWin);
  }
  return out;
}

function ratingRanks(w: World, rows: Row[]): Map<string, number> {
  return new Map(rows.map(({ id }) => ({ id, rating: rating(w, id) })).sort(byClubRating).map(({ id }, i) => [id, i + 1]));
}

function worldWindowDay(w: World, date: DayKey, window: number[]) {
  const season = w.season;
  if (season.worldWindow?.start !== window[0]) {
    const places: Record<string, number> = {};
    for (const rows of Object.values(tablesNow(w))) {
      if (rows.some((row) => row.p > 0)) rows.forEach(({ id }, i) => { places[id] = i + 1; });
      else for (const [id, expected] of ratingRanks(w, rows)) places[id] = expected;
    }
    season.worldWindow = { start: window[0], places };
  }
  const clubs = [...w.clubs.values()].filter((c) => !c.folded).map(({ id, tier, rating }) => ({
    id, tier: season.tierOf[id] ?? tier, rating, place: season.worldWindow!.places[id] ?? 0,
  }));
  const activation = w.save.switch3a!;
  for (const s of windowDay(w.people, clubs, {
    season: season.id, day: w.save.day, deadline: w.save.day === window.at(-1),
    seed: hashSeed('world-market', String(season.id)), date,
    seedDate: activation.seedDate ?? activation.on, seasonsSinceSeed: season.id - (activation.season ?? season.id),
  })) {
    if (s.facts.kind === 'transfer' || s.facts.kind === 'deadline') {
      const person = w.people.get(s.facts.personId);
      const player = person?.former && person.habitId ? w.roster.get(person.habitId) : undefined;
      if (person && player?.freeAgent && player.status === 'left') {
        w.roster.set(player.id, { ...player, freeAgent: { ...player.freeAgent, club: person.clubId, on: date } });
      }
    }
    pushStory(w, s);
  }
}

function checkWorldManagers(w: World, date: DayKey, matchday: number) {
  const brabo = [...w.past, ...w.matches].filter((m) => m.season === w.season.id && m.comp === 'league'
    && (m.home === OWN || m.away === OWN))
    .sort((a, b) => Number(Boolean(a.watched)) - Number(Boolean(b.watched)) || b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const braboTier = w.season.tierOf[OWN];
  const withoutBrabo = brabo.length ? standings(
    w.season.results[braboTier].filter((m) => m.home !== OWN && m.away !== OWN),
    Object.keys(w.season.tierOf).filter((id) => w.season.tierOf[id] === braboTier),
    w.season.deductions, rulesOf(w).awayWin,
  ) : [];
  const table = Object.values(tablesNow(w, true)).flatMap((rows) => {
    const expected = ratingRanks(w, rows);
    return rows.map(({ id, p, form }, i) => {
      const lastNonLoss = form.findLastIndex((result) => result !== 'L');
      const place = i + 1, rank = expected.get(id)!;
      const spoils = brabo.find((m) => m.opp === id)?.id;
      // Brabo's points can also move another club into underperformance territory.
      const alone = w.season.tierOf[id] === braboTier ? withoutBrabo.findIndex((row) => row.id === id) + 1 : 0;
      const tableSpoils = alone > 0 && place - rank >= 4 && alone - rank < 4 ? brabo[0]?.id : undefined;
      return { id, place, expected: rank, played: p, lostRun: form.length - lastNonLoss - 1, spoils, tableSpoils };
    });
  });
  const season = w.season.id;
  for (const s of managerCheck(w.people, table, { season, matchday, seed: hashSeed('world-managers', String(season)), date })) pushStory(w, s);
}
function playoffSemis(w: World, date: DayKey, plan: DayPlan, auto: boolean, before: number): number {
  const tables = tablesNow(w);
  let n = 0;
  for (const t of shapeOf(w.season).divisions.filter((x) => x > 1)) {
    const semis = playoffPairs(tables[t], rulesOf(w).upDown);
    const winners: string[] = [];
    for (const [h, a] of semis) {
      let score: [number, number], pens: [number, number] | undefined;
      if (h === OWN || a === OWN) {
        const m = braboW(w, date, plan, 'playoff', h, a, auto, 'Playoff semi-final', (before + ++n) as 1 | 2);
        if (!m) { winners.push(''); continue; } // waiting: its winner is filled in when the match is finished (settle)
        score = m.score; pens = m.pens;
      } else { score = otherResult(w, date, 'playoff', h, a, 'po'); if (score[0] === score[1]) pens = penalties(rating(w, h), rating(w, a), rng(hashSeed(sd(w, date), 'popens', h))); }
      winners.push(resultOf(score, pens) === 'L' ? a : h);
    }
    w.season.playoffs[t] = { semis, semiWinners: winners, ...(winners.every(Boolean) ? { final: [winners[0], winners[1]] as [string, string] } : {}) };
  }
  return n;
}
function playoffFinals(w: World, date: DayKey, plan: DayPlan, auto: boolean, before: number): number {
  let n = 0;
  for (const t of shapeOf(w.season).divisions.filter((x) => x > 1)) {
    const po = w.season.playoffs[t];
    if (!po?.final) continue;
    const [h, a] = po.final;
    let score: [number, number], pens: [number, number] | undefined;
    if (h === OWN || a === OWN) {
      const m = braboW(w, date, plan, 'playoff', h, a, auto, 'Playoff final', (before + ++n) as 1 | 2, true);
      if (!m) continue; // waiting: the winner is set when the match is finished (settle)
      score = m.score; pens = m.pens;
    } else { score = otherResult(w, date, 'playoff', h, a, 'pof', true, true); if (score[0] === score[1]) pens = penalties(rating(w, h), rating(w, a), rng(hashSeed(sd(w, date), 'pofpens', h))); }
    po.winner = resultOf(score, pens) === 'L' ? a : h;
  }
  return n;
}
/** Out of every competition on a cup day: the reserves play a friendly that counts for nothing. */
function friendly(w: World, date: DayKey, plan: DayPlan, auto: boolean) {
  const tier = w.season.tierOf[OWN];
  const pool = [...w.clubs.values()].filter((c) => c.id !== OWN && !c.folded && Math.abs(c.tier - tier) <= 1);
  const opp = pick(rng(hashSeed(sd(w, date), 'friendly')), pool).id;
  braboW(w, date, plan, 'friendly', OWN, opp, auto, 'Friendly');
}

/**
 * World 2's season end (ledger O38, league spec §7, §8): the table moves every club (top two and the playoff winner up,
 * the bottom three down, Brabo included), Brabo's level check may add one step, Division Eight's bottom three swap
 * with the pool. Clubs drift by finish and the lore events, clipped to their division's band. Old Selves of real
 * months join and retire. Then the same money, tree, ground and event as the old world, keyed to stages.
 */
function endSeason2(w: World, date: DayKey) {
  assistAll(w); // the tables, cups and playoffs need every result
  if (on4(w.save, date)) reviewLeaders(w, date);
  if (on2b(w.save, date)) {
    const best = playerOfSeason([...w.past, ...w.matches], w.season.id);
    if (best) awardCard(w, date, best.event, best.note, String(w.season.id));
  }
  const tables = tablesNow(w);
  if (on3a(w.save, date)) {
    const expected = new Map<string, number>();
    for (const rows of Object.values(tables)) for (const [id, place] of ratingRanks(w, rows)) expected.set(id, place);
    seasonAwardsDay(w, date, tables, expected);
  }
  const shape = shapeOf(w.season);
  const winners: Partial<Record<Tier, string>> = {};
  for (const t of shape.divisions) if (w.season.playoffs[t]?.winner) winners[t] = w.season.playoffs[t]!.winner;
  const live = [...w.clubs.values()].filter((c) => !c.folded);
  const pool = live.filter((c) => c.pool).map((c) => ({ id: c.id, rating: c.rating }));
  // The level check's rate: Brabo's level night against a division's clubs, worked out only when it is needed.
  let lv: LevelNight | undefined | null = null;
  const rateIn = (d: number) => {
    if (lv === null) lv = levelNightIn(w, date);
    if (!lv) return 0.4; // no real nights: the check cannot move Brabo either way
    return winRate(lv, live.filter((c) => !c.pool && c.tier === d && c.id !== OWN).map((c) => ({ id: c.id, rating: c.rating, style: c.style }))).w;
  };
  const moves = seasonEnd2(tables, winners, { own: OWN, pool, rateIn, upDown: rulesOf(w).upDown });
  w.season.endedOn = date;
  w.season.final = { tables, up: moves.up, down: moves.down, ...(moves.level ? { level: moves.level } : {}), pool: moves.pool };
  const from = w.season.tierOf[OWN];
  if (moves.level) {
    const l = moves.level, pct = Math.round(l.rate * 100);
    w.news.push({ id: `${date}:level`, date, kind: 'club', text: l.dir === 'up'
      ? `Up two. Champions of ${shape.name(from)}, and the last four weeks would still win ${pct}% of matches in ${shape.name(l.to + 1)}: Brabo go straight past it to ${shape.name(l.to)}. ${clubById(l.swap).name} finished just above the drop there and go down a division to make room.`
      : `Down two. Relegated from ${shape.name(from)}, and the last four weeks would win only ${pct}% of matches in ${shape.name(l.to - 1)}: Brabo go down to ${shape.name(l.to)}. ${clubById(l.swap).name} go up a division in their place.` });
  }
  const divOf = applyMoves2(w.season.tierOf, moves);
  const old = (id: string) => Boolean(w.clubs.get(id)?.old);
  const skip = (id: string) => id === OWN || old(id);
  const r = rng(hashSeed('world', String(w.save.season)));
  const turn = worldTurn(live.map((c) => {
    const def = clubById(c.id);
    return { id: c.id, name: def.name, rating: c.rating, tier: (divOf[c.id] ?? POOL) as Tier, kind: c.old ? 'old' : c.id === OWN ? 'own' : def.kind, abilities: def.known.map((a) => a.name) };
  }), r, { trouble: rulesOf(w).trouble, bands: Object.fromEntries(PYRAMID.map((p) => [String(p.no), p.band])) });
  const settled = settle2(live, [...turn.changes, ...tableDrift(tables, skip)], (id) => divOf[id], skip);
  for (const c of settled) {
    const d = divOf[c.id];
    w.clubs.set(c.id, { ...c, tier: (d ?? POOL) as Tier, pool: d === undefined ? true : undefined, style: turn.styles[c.id] ?? c.style });
  }
  turn.headlines.forEach((x, i) => w.news.push({ id: `${date}:world:${i}`, date, kind: 'world', text: x.text, clubId: x.clubId }));
  if (moves.pool.out.length) w.news.push({ id: `${date}:pool`, date, kind: 'world', text: `Out of the league: ${moves.pool.out.map((id) => clubById(id).name).join(', ')}. In from abroad: ${moves.pool.in.map((id) => clubById(id).name).join(', ')}.` });
  refreshOldSelves2(w, date);
  const to = w.clubs.get(OWN)!.tier;
  const up = to < from;
  const base = seasonMoney(w, date, tables, moves.up, stageOf(to));
  treeSeasonEnd(treeCtx(w), date, tables, up, base);
  tenancyAtSeasonEnd(w, date, up);
  startFundedBuild(w, date);
  if (up && crestStepFor(stageOf(to)) > w.save.crest.step) w.save.crestPending = crestStepFor(stageOf(to));
  globeSeasonEnd(w, date, w.save.season);
  const ev = nextEvent(w.save.season, w.save.eventState, rng(hashSeed('event', String(w.save.season))));
  w.save.eventState = ev.state;
  w.save.phase = 'event';
  w.save.event = { id: ev.id, days: ev.days };
  w.save.day = 1;
  w.season.nextDeductions = turn.deductions;
}
/** World 2: months with real data join as Old Selves (at most seven), each in the division its rating falls in. */
function refreshOldSelves2(w: World, date: DayKey) {
  const current = [...w.clubs.values()].filter((c) => c.old && !c.folded).map((c) => ({ ...c.old!, id: c.id }));
  const seen = [...(w.save.retired ?? []).map((o) => o.month ?? ''), ...current.map((o) => o.month ?? '')];
  const turn = rollOldSelves2(current, monthsFromHealth2(w.h, date), seen);
  if (!turn.joined.length && !turn.retired.length) return;
  const seated = seatOldSelves([...w.clubs.values()], turn, (c) => c.id !== OWN && !c.old && !c.id.startsWith('os'), POOL);
  for (const c of seated) w.clubs.set(c.id, c as FbClub);
  if (turn.retired.length) w.save.retired = [...(w.save.retired ?? []), ...turn.retired.map((o) => ({ ...o, id: `retired:${o.month ?? o.name}` }))];
  for (const o of turn.joined) w.news.push({ id: `${date}:old:${o.month}`, date, kind: 'club', clubId: o.id, text: `${o.name} join the league in ${shapeOf(w.season).name(o.tier)}: a month of your own nights, rated ${o.rating}.` });
}
/** Finished months before `before`'s month, each with its real nights (rotation nights and unlogged nights left out). */
export function monthsFromHealth2(h: Health, before: DayKey) {
  const cur = before.slice(0, 7);
  const by = new Map<string, AxisValues[]>();
  for (const [d, day] of h.days) {
    const m = d.slice(0, 7);
    if (m >= cur || usesRotation(day?.status)) continue;
    const v = nightFor(h, d);
    if (Object.values(v.flags).filter(Boolean).length >= 4) continue;
    by.set(m, [...(by.get(m) ?? []), v.values]);
  }
  return [...by].map(([month, values]) => ({ month, values }));
}
/**
 * Brabo's level (league spec §7): the median of the real nights in the last 28 days (rotation and unlogged nights
 * left out) with what it would carry tonight: the armband, the week's stack, its abilities, the ground's, the tree's
 * and its loans'. Undefined with no real night. Reads the world without changing it.
 */
export function levelNightIn(w: Pick<World, 'h' | 'save' | 'bundles'>, date: DayKey): LevelNight | undefined {
  const nights: AxisValues[] = [];
  for (let d = addDays(date, -(LEVEL_DAYS - 1)); d <= date; d = addDays(d, 1)) {
    const day = w.h.days.get(d);
    if (!day || usesRotation(day.status)) continue;
    const v = nightFor(w.h, d);
    if (Object.values(v.flags).filter(Boolean).length >= 4) continue;
    nights.push(v.values);
  }
  const values = typicalNight(nights);
  if (!values) return undefined;
  const save = structuredClone(w.save); // tree boosts are spent by a real match, never by a probe
  const slots = new Set(save.slots);
  const ctx: MatchCtx = { comp: 'league', derby: false, auto: false, firstMeeting: false };
  const done = [...w.bundles.values()].filter((b) => b.done).map((b) => b.id);
  const loans = globeOf(save).loans.map((l) => l.key);
  return {
    values, nights: nights.length,
    captain: slots.has('armband') ? armbandOf(save, date) : undefined,
    stack: slots.has('stack') ? save.earned.filter((e) => e.date > addDays(date, -7)).length : 0,
    abilities: [...braboAbilities(save.slots), ...groundAbilities(done), ...treeAbilities({ save, bundles: w.bundles }, ctx, true).abilities, ...loanAbilities(save, loans, date, globeRules(save, w.bundles.values()).loan)],
  };
}

/**
 * Brabo's level and placing now (league spec §7, decision 3a): gathers the last 28 days' real nights and tonight's
 * bonuses from the save, then simulates them against each division given. LG-4 calls this to start the new world,
 * and after any absence of 28 days or more. Reads only.
 */
export async function braboPlacing(date: DayKey, divisions: Record<number, SimClub[]>): Promise<Placing & { night?: LevelNight }> {
  const save = await db.fbSave.get('save');
  if (!save) return { ...placeBrabo(undefined, divisions) };
  const h = await loadHealth();
  const bundles = new Map((await db.fbBundles.toArray()).map((b) => [b.id, b]));
  const night = levelNightIn({ h, save, bundles }, date);
  return { ...placeBrabo(night, divisions), ...(night ? { night } : {}) };
}

function playEventDay(w: World, date: DayKey, auto: boolean) {
  const ev = w.save.event!;
  // Engine 2, layer 4: youngsters now come to the Sunday trials (spec §9.2), not a season intake.
  const plan: DayPlan = { day: w.save.day, kind: 'event', event: ev.id, round: `${EVENTS[ev.id].name}, day ${w.save.day} of ${ev.days}` };
  if (ev.id === 'worldcup') worldCupDay(w, date, plan, auto);
  else if (ev.id === 'clubworld') clubWorldDay(w, date, plan, auto);
  else {
    const pool = [...w.clubs.values()].filter((c) => c.id !== OWN && !c.folded && (ev.id !== 'oldselves' || c.old));
    const opp = pick(rng(hashSeed(date, 'event', ev.id)), pool.length ? pool : [...w.clubs.values()].filter((c) => c.id !== OWN)).id;
    brabo(w, date, plan, 'event', OWN, opp, auto, plan.round);
  }
  w.save.day++;
  if (w.save.day > ev.days) {
    const next = w.save.season + 1;
    const ded = w.season.nextDeductions ?? {};
    if (on3a(w.save, date)) {
      w.season.playerSummary = Object.fromEntries([...w.people.values()]
        .filter((p) => (p.kind === 'player' || p.kind === 'youth') && p.retired === null)
        .map((p) => [p.id, { goals: p.season.goals, rating: p.rating }]));
    }
    w.oldSeasons.push(w.season);
    const top4 = w.season.final?.tables[1].slice(0, 4).map((r) => r.id);
    w.season = newSeason2(next, addDays(date, 1), [...w.clubs.values()], ded, top4, w.save);
    if (on3a(w.save, date)) {
      const activation = w.save.switch3a!;
      const clubs = [...w.clubs.values()].flatMap((c) => {
        const def = worldClub(c.id);
        const floor = (WORLD.bands[w.season.tierOf[c.id]] ?? WORLD.bands[8])[0];
        return def ? [{ id: c.id, nation: def.country, floor }] : [];
      });
      for (const s of seasonTurn(w.people, {
        season: next, seasonsSinceSeed: next - (activation.season ?? next - 1),
        seedDate: activation.seedDate ?? activation.on, date, seed: hashSeed('season-turn', String(next)),
        names: inventedName, clubs,
      })) pushStory(w, s);
      refreshRealPlayers(w, date);
    }
    congressSits(w, next, addDays(date, 1));
    w.save.season = next;
    w.save.phase = 'season';
    w.save.event = undefined;
    w.save.day = 1;
  }
}

/** Each awakened axis plays with its trait: +1 on its own chance type. */
const awakenedTraits = (save: FbSave) => (Object.keys(save.awakenings) as (keyof typeof save.awakenings)[])
  .filter((a) => save.awakenings[a]?.length)
  .map((a) => ({ id: `trait:${a}`, name: TRAIT[a], axis: a, d: 1, when: 'own-type' as const }));

/** Release 1 (C2, R3 q-meds3): the physio storyline opens on an injury and closes when you're cleared; a full week earns a clean bill. */
function physioNews(w: World, meds: MedDay[], date: DayKey, state: 'fit' | 'knock' | 'injury', heal: number) {
  const before = physio(meds, addDays(date, -1), w.save.physioRoom, heal).state;
  const say = (id: string, text: string) => { if (!w.news.some((n) => n.id === id)) w.news.push({ id, date, kind: 'club', text }); };
  if (state === 'injury' && before !== 'injury') {
    const week = meds.filter((d) => !d.allTaken && d.date >= addDays(date, -7)).length >= 3;
    say(`${date}:physio`, `Physio room: ${week ? 'three missed medicine days this week' : 'two missed medicine days in a row'}. Rest drops by 4 for two matches while the physio works on it.`);
  } else if (state === 'fit' && before === 'injury') {
    say(`${date}:cleared`, 'Cleared by the physio. Back in full training.');
  }
  if (weekday(date) === 6 && medItems(w.h.settings.checklist ?? []).length && cleanBill(meds, date)) say(`${date}:cleanbill`, 'A clean bill of health: every medicine kept this week. The physio has nothing to do.');
}

/** One Brabo match: build the input from Health, play it, store it. */
/** Brabo's match, played whole. */
const brabo = (w: World, date: DayKey, plan: DayPlan, comp: Comp, home: string, away: string, auto: boolean, round?: string, leg?: 1 | 2, neutral = false): StoredMatch =>
  braboMaybe(w, date, plan, comp, home, away, auto, round, leg, neutral, false)!;
/** Brabo's match in a competition whose matches wait: set up and left waiting for the owner (null). Event nights play on the spot. */
const braboW = (w: World, date: DayKey, plan: DayPlan, comp: Comp, home: string, away: string, auto: boolean, round?: string, leg?: 1 | 2, neutral = false): StoredMatch | null =>
  braboMaybe(w, date, plan, comp, home, away, auto, round, leg, neutral, WAITS.has(comp));
/** Brabo's match; with `wait`, it is set up and left waiting for the owner (null). */
function healingStaffEvents(w: World, date: DayKey, meds: MedDay[], actual: ReturnType<typeof physio>) {
  const penalty = (result: ReturnType<typeof physio>) => result.mods[0]?.d ?? 0;
  for (const staff of ['physio', 'club-doctor', 'hydrotherapist']) {
    if (!staffAtWork(w.save, staff)) continue;
    // The pool's healing is a building effect. Its hydrotherapist reports it only while at work.
    const eng = engineOf(w.save);
    const save = staff === 'hydrotherapist' ? w.save : { ...w.save, tree: { ...eng, leave: [...eng.leave, staff] } };
    const bundles = staff === 'hydrotherapist' ? new Map(w.bundles) : w.bundles;
    if (staff === 'hydrotherapist' && !bundles.delete('training-pool')) continue;
    const without = physio(meds, date, w.save.physioRoom, healNow(save, bundles));
    if (penalty(actual) > penalty(without)) {
      staffEvent(w, date, { staff, weight: 2, vars: { report: staff === 'hydrotherapist'
        ? 'The pool eased the knock before kick-off.' : 'Rest is moving more freely before kick-off.' } });
    }
  }
}

function braboMaybe(w: World, date: DayKey, plan: DayPlan, comp: Comp, home: string, away: string, auto: boolean, round?: string, leg?: 1 | 2, neutral = false, wait = false): StoredMatch | null {
  const oppId = home === OWN ? away : home;
  // Power rule 2 (season 2 on): records logged since the previous Brabo match was set up count once, for this one.
  const setNow = Date.now();
  const sinceMs = Math.max(previousSetupMs([...waitingOf(w.save), ...w.past, ...w.matches], setNow), w.lastSetup ?? 0);
  w.lastSetup = setNow;
  const night = nightFor(w.h, date, { rule: powerRuleFor(w.season.id), sinceMs, untilMs: setNow });
  const day = w.h.days.get(date);
  const rotation = usesRotation(day?.status);
  const sick = day?.status === 'sick';
  const recent = [...w.past, ...w.matches].filter((m) => !m.rotation && m.date > addDays(date, -28) && m.date < date);
  const raw = rotation ? rotationShape(recent.map((m) => m.values)) : night.values;
  // Engine 2: tonight = 70% today + 30% squad. A sick day plays the rotation squad (the bench) at 100% squad value.
  // An axis with no data tonight keeps its no-data value: the squad does not paper over a blank.
  const tonight = nightOptsFor(w.save, w.roster, w.h, date, oppId, raw, rotationOf(w.save, w.bundles.values()), undefined, w.squad);
  // Layer 4: tonight's loans (they play only if their unit was logged), False nine and Two fronts.
  const lastLeague = comp === 'continental' ? [...w.matches].reverse().find((x) => x.date === date && x.comp === 'league') ?? waitingOf(w.save).find((x) => x.date === date && x.prep.comp === 'league')?.prep : undefined;
  const world = globeNight(w.save, w.bundles.values(), date, rotation ? {} : night.flags, sick || rotation, restedForLeague(w.roster, lastLeague));
  const team = squadNight(w.roster, raw, sick, { ...tonight.opts, ...world });
  const blended = rotation && !sick ? raw : team.values;
  const flags = rotation ? {} : { ...night.flags };
  const values = { ...blended };
  for (const a of AXES) if (flags[a]) values[a] = raw[a];
  for (const c of w.save.contracts ?? []) {
    const a = habitById(c.habit).axis;
    if (!flags[a]) {
      const weighted = values[a] * c.weight;
      values[a] = Math.min(20, tonight.opts.wholeAxes ? Math.round(weighted) : weighted);
    }
  }
  for (const hb of w.save.sold ?? []) { const a = habitById(hb).axis; values[a] = 10; flags[a] = 'no-data'; }
  // Release 1 (R3 b-lowlog): on a low-log week, with the chosen habit logged, the rest plays at your typical level.
  if (!rotation && lowLogOn(w.save.lowLog, date)) {
    const ll = lowLogNight(values, flags, typicalShape(recent.map((x) => x.values)), w.save.lowLog.axis);
    if (ll.applied) { Object.assign(values, ll.values); for (const a of AXES) if (!ll.flags[a]) delete flags[a]; }
  }
  const pre: Mod[] = [];
  const meds = Array.from({ length: 9 }, (_, i) => addDays(date, -(i + 1))).map((d) => ({ date: d, allTaken: medsTaken(w.h, d) }));
  const heal = healNow(w.save, w.bundles);
  const doc = physio(meds, date, w.save.physioRoom, heal);
  pre.push(...doc.mods);
  if (on2b(w.save, date) && heal > 0) healingStaffEvents(w, date, meds, doc);
  physioNews(w, meds, date, doc.state, heal);
  const nightOuts = [...w.h.days.values()].filter((d) => d.nightOut).map((d) => d.date);
  if (cards(nightOuts, date).red) pre.push(redCardMod(values.Rest));
  // Release 1 (R3 b-morale): after a defeat the dressing room responds, +1 on the axis that let you down (never on a rotation night).
  const prevMatch = [...w.past, ...w.matches].filter((x) => x.date < date).pop();
  if (!rotation) { const dr = dressingRoom(prevMatch); if (dr) pre.push(dr); }
  // The comeback lift: +1, at most, on the first fully logged day after a gap (never on a rotation night).
  if (!rotation && comebackOn(w.h, date)) { const lift = comebackLift(values, flags); if (lift) pre.push(lift); }
  if (armbandHarmony(w.save.captains) && w.save.harmonyAt !== w.save.captains.length) {
    for (const a of AXES) pre.push({ axis: a, d: 1, why: 'Harmony', kind: 'ability' });
    w.save.harmonyAt = w.save.captains.length;
  }
  const club = w.clubs.get(oppId);
  const def = clubById(oppId);
  const rival = w.save.rivals.find((r) => r.clubId === oppId);
  const derby = isDerby(w.save.rivals, oppId);
  const xi = on3a(w.save, date) ? matchXi(w, oppId, date, false) : undefined; // a form move never reaches Brabo's own match
  const opp = opponentFor(def, { rating: club?.rating, derby, xi, expected: xi && expectedRating(w, oppId, baseRating(w, oppId)) });
  const oppXi: PausedPrep['oppXi'] = xi?.map(({ id, name, position, rating, standInKeeper }) => ({
    id, name, position: position ?? 'MF', rating, ...(standInKeeper ? { standInKeeper } : {}),
  }));
  if (xi) {
    for (const p of xi) if (p.habitId) {
      pushStory(w, story(date, { kind: 'facing', personId: p.id, habitId: p.habitId, clubId: oppId, matchDate: date }, {
        weight: 60, subjects: { clubs: [OWN, oppId], people: [p.id], habits: [p.habitId] },
      }));
    }
    serveBans(w.people, oppId);
  }
  const firstMeeting = !w.save.met.includes(oppId);
  const lastMine = [...w.past, ...w.matches].filter((m) => m.date < date).pop();
  const braboTier = w.season.tierOf[OWN];
  const ctx: MatchCtx = {
    comp, derby, auto, firstMeeting, matchday: plan.matchday,
    last5: (plan.matchday ?? 0) >= leagueMatchdays(worldOf(w.season)) - 4, vsHigher: (club?.tier ?? 6) > braboTier,
    familiarAxis: club?.old?.best, prevBest: lastMine ? bestAxis(lastMine.values) : undefined,
    final: /(^|, )Final$|Playoff final/.test(round ?? ''),
  };
  const conds = conditions(w.h, date, night.input, auto);
  if ((plan.matchday ?? 0) % 7 === 0 && plan.matchday) conds.push('every-7th');
  if ([...w.past, ...w.matches].some((m) => m.opp === oppId && m.result === 'L')) conds.push('beat-them-before');
  let braboHome = neutral ? home === OWN : oppId === 'zur' && !w.save.moved ? false : home === OWN;
  if (braboHome && lockedOutTonight(w, plan, date)) braboHome = false;
  const seed = hashSeed(date, home, away, comp, String(leg ?? 0), ...slotKey(w.slot));
  const tree = treeAbilities(w, ctx, braboHome);
  const slots = new Set(w.save.slots);
  // Chances are sized against your typical shape: the median of the real nights in the last 28 days (one per date).
  const nights = new Map<DayKey, AxisValues>();
  for (const x of recent) if (!nights.has(x.date)) nights.set(x.date, x.values);
  const input: MatchInput = {
    seed, values, opp, home: braboHome, neutral,
    ...(tonight.opts.wholeAxes ? {} : { fractionalAxes: true }),
    typical: typicalFor([...nights.values()]),
    // The rating rules this match is set up under: stamped so a paused match finishes by the rules it began with.
    parity: 2,
    fog: AXES.filter((a) => flags[a] === 'not-logged'),
    fuelSpread: rotation || flags.Fuel ? 0 : nightOutSpread(w.h, date, night.input.targets),
    captain: slots.has('armband') ? armbandOf(w.save, date) : undefined,
    stack: slots.has('stack') ? w.save.earned.filter((e) => e.date > addDays(date, -7)).length : 0,
    // Engine 2: a player's traits play while it starts (an Awakening's trait became its player's first limit break).
    abilities: [...braboAbilities(w.save.slots), ...(w.save.engine === 2 ? traitAbilities(team.xi, w.roster) : awakenedTraits(w.save)), ...groundAbilities(doneBundles(w)), ...tree.abilities, ...loanAbilities(w.save, team.loansPlayed, date, globeRules(w.save, w.bundles.values()).loan)],
    bench: benchFor(w, date, team.xi), pre, conds, ctx,
    condCap: rotation ? undefined : condCapFor(w.h, date),
    rival: rival ? twistOf(rival) : oppId === legendId() ? rivalTwist(legendId(), 'legend') : undefined,
  };
  const prep: PausedPrep = {
    day: plan.day, matchday: plan.matchday, comp, round, home, away, oppId, braboHome, values, flags, xi: team.xi,
    ...(oppXi?.length ? { oppXi } : {}),
    ...(xi ? { worldRatings: [rating(w, home), rating(w, away)] as [number, number] } : {}),
    setPiece: tonight.setPiece, tactic: tonight.tactic, captains: tonight.captains, ...(tonight.opts.latest ? { latest: tonight.opts.latest } : {}), nudges: team.nudges.length ? team.nudges : undefined, loansPlayed: team.loansPlayed,
    rotation, sick, auto, derby, vsHigher: Boolean(ctx.vsHigher), rival: Boolean(rival) || oppId === legendId(), oldSelf: Boolean(club?.old), braboTier,
    ...(w.slot ? { slot: w.slot } : {}), ...(leg ? { leg } : {}),
  };
  if (comp === 'league' || wait) {
    // Matchday (spec §2.3–2.5): a league night has calls, and plays the plan (tempo, the read, a card) set for it.
    const p: PausedMatch = {
      id: matchIdFor(date, leg, w.slot), date, season: w.save.season, input: { ...input, rival: undefined } as PausedMatch['input'],
      rivalTwist: rival ? 'rival' : oppId === legendId() ? 'antigoon' : undefined,
      style: club?.style ?? def.style, scouted: readScouted(scoutLevel(w.save, oppId, date)), prep, picks: [],
    };
    w.probe?.push({ date, input: pausedInput(p, w.save, { watch: false }), comp, oppId, round });
    if (wait) {
      // Set up and stopped: it waits on the save until the owner watches or skips it.
      setWaiting(w, withAdded(waitingOf(w.save), { ...p, setupAt: setNow }));
      return null;
    }
    const full = pausedInput(p, w.save, { watch: false });
    return stamped(braboTail(w, date, prep, playMatch(full), full.plan, undefined, readFor(p, w.save).line, leg), setNow);
  }
  w.probe?.push({ date, input, comp, oppId, round });
  const events = playMatch(input);
  let pens: [number, number] | undefined;
  if (events.score[0] === events.score[1] && penaltyComps.has(comp) && !(comp === 'worldcup' && leg) && !(comp === 'continental' && round?.includes('league phase'))) pens = penalties(values.Routine * 5, opp.rating, rng(hashSeed(String(seed), 'pens')));
  return stamped(braboTail(w, date, prep, events, undefined, undefined, undefined, leg, pens), setNow);
}
function recordBraboMatchStories(w: World, m: StoredMatch, prep: PausedPrep, score: [number, number], loansPlayed?: string[]) {
  const match = { id: m.id, home: m.home, away: m.away, score, spoils: m.id };
  const [homeRating, awayRating] = prep.worldRatings ?? [rating(w, m.home), rating(w, m.away)];
  recordResultStory(w, m.date, match, homeRating, awayRating);

  const ours = new Map<string, number>(), theirs = new Map<string, number>();
  for (const credit of m.credits ?? []) {
    const goals = credit.kind === 'goal' ? ours : credit.kind === 'opp-goal' ? theirs : undefined;
    if (goals) goals.set(credit.player, (goals.get(credit.player) ?? 0) + 1);
  }
  const playedLoans = new Map((w.save.globe?.loans ?? [])
    .filter((stay) => stay.world && loansPlayed?.includes(stay.key))
    .map((stay) => [loanPlayerId(stay), stay.loan]));

  const recordPerson = (p: Person, clubId: string, count: number) => {
    if (p.retired !== null) return;
    const total = { apps: p.total.apps + 1, goals: p.total.goals + count };
    w.people.set(p.id, { ...p, total, season: { ...p.season, apps: p.season.apps + 1, goals: p.season.goals + count } });
    recordGoalStory(w, m.date, match, { id: p.id, clubId, habitId: p.habitId, careerGoals: total.goals }, count);
  };
  for (const id of new Set(m.xi?.map((place) => place.player))) {
    const player = w.roster.get(id);
    const personId = player?.realId ?? playedLoans.get(id);
    const person = personId ? w.people.get(personId) : undefined;
    const count = ours.get(id) ?? 0;
    if (person) recordPerson(person, OWN, count);
    else if (player) recordGoalStory(w, m.date, match, { id, clubId: OWN, habitId: id, careerGoals: player.goals }, count);
    else if (count >= 3) recordGoalStory(w, m.date, match, { id, clubId: OWN, careerGoals: count }, count);
  }
  for (const { id } of prep.oppXi ?? []) {
    const person = w.people.get(id);
    if (person) recordPerson(person, m.opp, theirs.get(id) ?? 0);
  }
}

const stamped = (m: StoredMatch, at: number): StoredMatch => { m.setupAt = at; return m; };

/** After the whistle: store the match and everything it moves (morale, rivals, players, the tree, the news). */
function braboTail(w: World, date: DayKey, prep: PausedPrep, events: MatchEvents, played?: MatchPlan, half2?: Tactic, read?: string, leg?: 1 | 2, pens?: [number, number]): StoredMatch {
  const { comp, round, home, away, oppId, braboHome, values, flags, rotation, sick, auto, derby } = prep;
  const def = clubById(oppId);
  const club = w.clubs.get(oppId);
  const braboTier = prep.braboTier;
  const ctx = { vsHigher: prep.vsHigher };
  const team = { xi: prep.xi, nudges: prep.nudges ?? [], loansPlayed: prep.loansPlayed };
  const tonight = { setPiece: prep.setPiece, tactic: prep.tactic };
  const plan = { day: prep.day, matchday: prep.matchday };
  const rival = prep.rival;
  const score: [number, number] = home === OWN ? events.score : [events.score[1], events.score[0]];
  const mineScore = events.score;
  const m: StoredMatch = {
    id: matchIdFor(date, leg, prep.slot ?? 0), date, season: w.save.season, day: plan.day, comp, round, home, away, opp: oppId, braboHome,
    values, flags, events, score: mineScore, pens, result: resultOf(mineScore, pens),
    xi: team.xi, credits: creditsFor(events, team.xi, def.name, undefined, tonight.setPiece, prep.oppXi),
    tactic: tonight.tactic, nudges: team.nudges.length ? team.nudges : undefined,
    watched: false, ended: 'assistant', rotation, auto, leg, derby, big: derby || comp !== 'league' || plan.matchday === leagueMatchdays(worldOf(w.season)),
  };
  if (comp === 'league' && played) {
    // Matchday (spec §2.4–2.6): the plan it played, a card used up, and after a win the pick of three.
    const pl = w.save.plans?.[date];
    const card = pl?.card && (w.save.tacticCards ?? []).includes(pl.card) ? pl.card : undefined;
    m.plan = { tactic: prep.tactic.pick, tempo: played.tempo ?? 'normal', width: pl?.width ?? 'middle', ...(card ? { card } : {}), ...(half2 ? { half2 } : {}), ...(read ? { read } : {}) };
    if (card) { const k = w.save.tacticCards!.indexOf(card); w.save.tacticCards = w.save.tacticCards!.filter((_, i) => i !== k); }
    if (m.result === 'W') {
      const unscouted = Object.entries(w.season.tierOf).filter(([id, t]) => t === braboTier && id !== OWN && id !== oppId && !isScouted(w.save, id, date)).map(([id]) => id).sort();
      m.pick = { tiles: pickOffer(m.id, unscouted, (w.save.tacticCards ?? []).length, CAST_IDS) };
    }
  }
  if (!w.save.met.includes(oppId)) w.save.met = [...w.save.met, oppId];
  const last4 = [...w.past, ...w.matches].filter((x) => x.date < date).slice(-4).map((x) => x.result);
  const finalWon = m.result === 'W' && round === 'Final';
  for (const mo of momentsOf({ events, result: m.result, home: braboHome, derby, vsHigher: Boolean(ctx.vsHigher), finalWon, last4, auto })) {
    const ab = abilityFor(mo);
    if (ab && !w.save.earned.some((e) => e.id === ab.id)) w.save.earned = [...w.save.earned, { id: ab.id, date }];
  }
  const meeting = (x: StoredMatch): Meeting => ({ clubId: x.opp, result: x.result, comp: x.comp, final: /Final$|Playoff final/.test(x.round ?? ''), derby: x.derby, lastDay: x.comp === 'league' && plan.matchday === leagueMatchdays(worldOf(w.season)) && x.id === m.id, margin: Math.abs(x.score[0] - x.score[1]) });
  // Rivals are clubs you keep meeting: never friendlies, event nights or World Cup nations.
  if (comp !== 'friendly' && comp !== 'event' && comp !== 'worldcup') {
    const hist = [...w.past, ...w.matches].filter((x) => x.comp !== 'friendly' && x.date < date).map(meeting);
    const r = afterMatch(w.save.rivals, hist, meeting(m), date, bestAxis(m.values), weakestAxis(m.values));
    if (r.rivals !== w.save.rivals) w.save.rivals = r.rivals;
    if (r.born) {
      w.save.rivalMoments = [...(w.save.rivalMoments ?? []), r.born.clubId];
      w.news.push({ id: `${date}:rival:${r.born.clubId}`, date, kind: 'back', clubId: r.born.clubId, matchId: m.id, text: `A rival is born. ${clubById(r.born.clubId).name}: ${howText(r.born).toLowerCase()}` });
    }
    if (r.faded) w.news.push({ id: `${date}:fade:${r.faded}`, date, kind: 'club', clubId: r.faded, matchId: m.id, text: `Five wins in a row: the rivalry with ${clubById(r.faded).name} fades.` });
  }
  // Release 1 (C6): the first match back after Rotation XI nights reports how they did while you were away.
  if (!rotation) {
    const before = [...w.past, ...w.matches].filter((x) => x.date < date);
    const away: StoredMatch[] = [];
    for (let k = before.length - 1; k >= 0 && before[k].rotation; k--) away.unshift(before[k]);
    const line = backLine(away);
    if (line && !w.news.some((n) => n.id === `${date}:back`)) w.news.push({ id: `${date}:back`, date, kind: 'club', matchIds: away.map((x) => x.id), text: line });
  }
  // League pace: research from league matches comes once a day, from the day's first league match.
  const lessonDue = comp !== 'league' || ![...w.past, ...w.matches].some((x) => x.date === date && x.comp === 'league');
  // Engine 2 has no new Awakenings: a player's limit breaks take their place (layer 2).
  w.matches.push(m);
  w.roster = creditMatch(w.roster, m);
  if (on3a(w.save, date)) {
    recordBraboMatchStories(w, m, prep, score, team.loansPlayed);
  }
  globeMatch(w.save, m, team.loansPlayed);
  if (lessonDue) treeMatch(treeCtx(w), m);
  if (on2b(w.save, date) || (comp === 'league' && w.save.switch2b)) matchCards(w, m, prep);
  afterNight(w, m, sick, def.name, braboTier);
  const run = [...w.past, ...w.matches].filter((x) => !x.rotation);
  let streak = 0;
  for (let k = run.length - 1; k >= 0 && run[k].result === m.result; k--) streak++;
  const situation = situationOf(m, { rival: Boolean(rival) || oppId === legendId(), oldSelf: Boolean(club?.old), streak });
  const lines = matchLines(m, factsFor(m, braboTier, streak, situation), w.used);
  w.news.push(...lines);
  w.used.push(...lines.map((n) => ({ id: n.lineId!, date: m.date })));
  return { ...m, score: score, pens: pens && home !== OWN ? [pens[1], pens[0]] : pens };
}

/** An older waiting league match leaves a gap in the run until its result is settled. */
function leagueCleanRuns(w: World, history: StoredMatch[], current: StoredMatch): Map<StoredMatch, number> {
  const league = history.filter((m) => m.comp === 'league').map((m) => ({ date: m.date, day: m.day, match: m }));
  const gaps = waitingOf(w.save).filter((p) => p.prep.comp === 'league').map((p) => ({ date: p.date, day: p.prep.day, match: undefined }));
  const fixtures = [...league, ...gaps].sort((a, b) => a.date.localeCompare(b.date) || a.day - b.day);
  const runs = new Map<StoredMatch, number>();
  let run: number | undefined = 0;
  let affected = false;
  for (const { match: m } of fixtures) {
    if (m === current) affected = true;
    else if (affected && (!m || m.score[1] !== 0)) break;
    if (!m) run = undefined;
    else if (m.score[1] !== 0) run = 0;
    else if (run !== undefined) {
      run++;
      if (affected) runs.set(m, run);
    }
  }
  return runs;
}

function matchCards(w: World, m: StoredMatch, prep: PausedPrep) {
  const history = [...w.past, ...w.matches];
  const bestMargin = history.reduce((best, x) => {
    if (x.result !== 'W' || x.date > m.date) return best;
    if (x.date === m.date) {
      // Stored match IDs carry the pace slot as a # suffix.
      const slot = Number(x.id.split('#')[1] ?? 0);
      const order = x.day - m.day || slot - (prep.slot ?? 0) || (x.leg ?? 1) - (m.leg ?? 1);
      if (order >= 0) return best;
    }
    return Math.max(best, x.score[0] - x.score[1]);
  }, 0);
  const cleanRuns = m.comp === 'league' ? leagueCleanRuns(w, history, m) : new Map<StoredMatch, number>();
  const oppTier = w.season.tierOf[m.opp];
  // Lower division numbers are higher in the pyramid.
  const vsHigher = oppTier !== undefined && oppTier < prep.braboTier;
  const fifties = [...new Set(m.xi?.map((x) => x.player))].flatMap((id) => {
    const p = w.roster.get(id);
    return p?.apps === 50 ? [{ id: p.id, name: p.name }] : [];
  });
  const events = cardEventsFor(m, { vsHigher, derby: prep.derby, bestMargin, cleanRun: cleanRuns.get(m) ?? 0, fifties });
  for (const { event, note } of events) awardCard(w, m.date, event, note, m.id, m.id);
  // A later result may have been seen before the owner filled this gap.
  for (const [later, run] of cleanRuns) {
    if (later === m) continue;
    const card = cleanSheetCard(later, run);
    if (card) awardCard(w, later.date, card.event, card.note, later.id, later.id);
  }
}

// ---- The club between matches (Part 4) ----
/** A youngster's day counts only through the real habit it is linked to (spec §9.2): never a day nothing was done. */
const youthDone = (w: World, y: FbSquadRow, date: DayKey) => linkedLogged(w.h, y.link, date);
/** Promoted youngsters whose habit was done that day come off the bench at 60'. */
function benchFor(w: World, date: DayKey, xi: XiPlace[]) {
  const capped = w.save.switch2a && date >= w.save.switch2a.on;
  return w.squad.filter((y) => {
    if (y.status !== 'promoted' || !y.link || !youthDone(w, y, date)) return false;
    if (!capped) return true;
    const player = w.roster.get(linkId(y.link));
    return player?.status === 'squad' && !xi.some((starter) => starter.player === player.id);
  }).slice(0, 2).map((y) => ({ axis: y.axis, plus: 2 }));
}
function staffEventsOn(w: World, date: DayKey): StaffEvent[] {
  return ((w.staffEvents ??= {})[date] ??= []);
}

function staffEvent(w: World, date: DayKey, event: StaffEvent) {
  if (on2b(w.save, date) && staffAtWork(w.save, event.staff)) staffEventsOn(w, date).push(event);
}

function staffReport(w: World, date: DayKey, events: StaffEvent[]) {
  const line = staffLineFor(events, date);
  if (line) w.news.push(line);
}

/** Settle pending reports with the fixtures, including when another tab finished one of them. */
function saveStaffReports(w: World, pending: FbSave['pendingStaffEvents']) {
  const next = { ...pending };
  const waitingDates = new Set(waitingOf(w.save).map((p) => p.date));
  for (const [date, fresh] of Object.entries(w.staffEvents ?? {})) {
    const events = [...(next[date] ?? []), ...fresh];
    if (waitingDates.has(date) && events.length) next[date] = events;
    else {
      staffReport(w, date, events);
      delete next[date];
    }
  }
  if (Object.keys(next).length) w.save.pendingStaffEvents = next;
  else delete w.save.pendingStaffEvents;
}

/** Run one night in memory. The caller decides whether to save it or use it as a preview. */
export function foldNight(w: World, date: DayKey, auto: boolean): void {
  const reports: Story[] | undefined = w.probe ? undefined : [];
  w.worldMatchReports = reports;
  if (!w.probe) applyMasterDay(w, date); // the Chance dry run never plays tonight's queued moves
  // The 1st: last month's awards, from the matches up to last night.
  if (on3a(w.save, date) && date.endsWith('-01')) monthAwardsDay(w, date);
  clubDay(w, date);
  playDay(w, date, auto);
  const moment = bigMomentOn(w, date);
  if (moment) w.save.master = { ...(w.save.master ?? emptyMaster()), bigMoment: moment };
  nightAfter(w, date);
  if (!w.probe) closeMasterDay(w, date);
  delete w.worldMatchReports;
  if (reports && on3a(w.save, date)) {
    const available = Math.max(0, STORIES_PER_DAY - w.stories.filter((s) => s.date === date).length);
    for (const s of reports.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id)).slice(0, available)) pushStory(w, s);
    seasonStories(w, date, (m) => m.comp === 'league' ? undefined : knockoutSpoils(w, m.comp as Comp, m.home, m.away));
    buildFront(w, date);
    buildRoundup(w, date);
  }
}

/** After the night's matches, send the staff report and prepare the next opponent's report. */
function nightAfter(w: World, date: DayKey) {
  const staffToday = [...(w.staffEvents?.[date] ?? [])];
  if (!on2b(w.save, date)) return;
  if (on3a(w.save, date)) {
    const tomorrow = addDays(date, 1);
    rollWorldLoans(w, tomorrow);
    outboundLoans(w, date, true);
    refreshWeeklyLoans(w, tomorrow);
  }
  if (on4(w.save, date)) story4Night(w, date, staffToday, date.endsWith('-01') ? monthsFromHealth2(w.h, date) : []);
  if (w.staffEvents?.[date] && !waitingOf(w.save).some((p) => p.date === date)) {
    staffReport(w, date, w.staffEvents[date]);
    delete w.staffEvents[date];
  }
  videoNight(w, date);
}
/** Every day: contracts count kept days; youngsters count logged days and may reach the bench. */
function clubDay(w: World, date: DayKey) {
  w.recordingDay = date;
  const switching = !w.save.switch2a;
  if (!w.save.switch2a) switchTo2a(w, date);
  if (!w.save.switch2b) switchTo2b(w, date);
  if (!w.save.switch3a && w.save.switch2b) switchTo3a(w, date);
  if (!w.save.switch4 && w.save.switch3a) switchTo4(w, date);
  if (w.save.switch2a && date >= w.save.switch2a.on) {
    const scouts = w.save.scouts ?? seedScouts(w.save, nextLeagueTier(w.save, w.season));
    const score = deskDayScore(w.save, w.h, date);
    const result = scoutNight(scouts, scoutWorld(w.save, w.season.tierOf, addDays(date, 1)), score, date);
    w.save.scouts = result.scouts;
    if (result.log.length) w.save.scoutLog = [...(w.save.scoutLog ?? []), ...(on3a(w.save, date) ? recordScoutPeople(w, result.log) : result.log)];
  }
  const input = axisInputFor(w.h, date);
  // A save from before contracts existed starts them now, for every habit still at the club.
  if (!w.save.contracts) w.save.contracts = contractsFor(date).filter((c) => !(w.save.sold ?? []).includes(c.habit));
  // Release 1 (C6): days on the injury list (sick, injured, a break) freeze contracts, as they already freeze form.
  if (w.save.contracts && !onInjuryList(w.h.days.get(date)?.status)) w.save.contracts = w.save.contracts.map((c) => {
    const next = contractDay(c, date, keptOn(c.habit, input));
    if (next.state !== c.state) w.news.push({ id: `${date}:contract:${c.habit}`, date, kind: 'club', text: next.state === 'due' ? `${habitById(c.habit).label} has earned a new contract. Renew it on the Deals page.` : `${habitById(c.habit).label} missed its contract line and is transfer-listed. No penalty in matches.` });
    return next;
  });
  // Layer 4: an international break day pauses the season (no matches); the tree and the world still run.
  breakStarts(w, date);
  // The desk (step 4): the day's spends and its unspent dice, before the ground and the tree count the day.
  if (!on2b(w.save, date)) deskDay(w, date);
  w.news.push(...lapseTalks(w.save, date), ...lapseLoanLeads(w.save, addDays(date, 1)));
  groundDay(w, date, input);
  treeDay(treeCtx(w), date, w.squad.filter((y) => (y.status === 'growing' || y.status === 'promoted') && youthDone(w, y, date)).length);
  // The cast (step 4): bond points from the day's habits, asks met, and research from perks at Close the day.
  castDay(w, date);
  // Layer 4: loans come and go, trials, youngsters grow (sessions from the linked habit, growth from kept bedtimes).
  const part3a = on3a(w.save, date);
  if (part3a) {
    rollWorldLoans(w, date);
    const globe = globeOf(w.save);
    const loans = globe.loans.map((stay) => stay.world && stay.from <= date && stay.until >= date
      ? { ...stay, world: { ...stay.world } } : stay);
    w.save.globe = { ...globe, loans };
    for (const stay of atClub(loans, date)) mentorDay(w, stay, date, (p) => loggedOn(w.h, p, date));
  }
  globeDay(w, date, w.save.season);
  const before = w.roster;
  const away = part3a ? loanOutIds(w.save, date) : undefined;
  const rules = rotationOf(w.save, w.bundles.values()).rules;
  const playerNews: FbNews[] = [];
  const part4 = on4(w.save, date);
  do {
    w.ctx = playerCtx(w.h, w.save, w.squad);
    playerNews.length = 0;
    w.roster = playersDay(before, w.h, w.ctx, date, academyIds(w.squad), false, rules, w.save.switch2a?.on, w.squad, playerNews, part3a ? globeOf(w.save).loans : [], away, part4);
    // Removing a link can free a senior from the academy or change a promoted player's rating.
  } while (switching && dropDepartedYouthLinks(w));
  w.news.push(...playerNews);
  if (part3a) retieRealPlayers(w, date, (p, day) => loggedOn(w.h, p, day));
  if (w.save.switch2a && date >= w.save.switch2a.on) cleanSquadPicks(w, date, switching);
  if (on2b(w.save, date)) rotationStaffEvents(treeCtx(w), date, w.ctx, before, w.roster, rules);
  if (part4) markLegends4(w, date);
  const legends = [...w.roster.values()].filter((p) => p.clubLegend && !before.get(p.id)?.clubLegend).map((p) => ({ id: p.id, name: p.name, why: p.clubLegend!.why }));
  if (legends.length) treeLegends(treeCtx(w), date, legends);
  // Departed players sign for a club in our division (spec §6).
  const tier = w.season.tierOf[OWN];
  const seats = Object.entries(w.season.tierOf).filter(([id, t]) => t === tier && id !== OWN && !w.clubs.get(id)?.folded).map(([id]) => ({ id, name: clubById(id).name, rating: rating(w, id) }));
  const fa = signFreeAgents(w.roster, date, seats, away);
  w.roster = fa.roster;
  w.news.push(...fa.news);
  if (w.save.switch2a && date >= w.save.switch2a.on) {
    w.news.push(...departureNews(before, w.roster, date, part3a ? w.people : undefined));
  }
  if (part3a) {
    for (const p of w.roster.values()) {
      if (p.status !== 'left' || !p.freeAgent?.club || before.get(p.id)?.freeAgent) continue;
      const person = habitPerson(p, p.freeAgent.club, p.freeAgent.on, w.save.globe?.nations[p.id]);
      const previous = w.people.get(person.id);
      if (previous && !previous.clubId) {
        person.clubs = [...previous.clubs, ...person.clubs];
        person.total = previous.total;
        person.season = previous.season;
      }
      w.people.set(person.id, { ...person, former: true });
    }
    refreshWeeklyLoans(w, date);
  }
  // Layer 4: nations for new players, duty on break days.
  globeAfterPlayers(w, date);
  if (part3a) outboundLoans(w, date);
}

function matchStaffEvents(w: World, m: StoredMatch, tier: Tier) {
  for (const staff of ['groundsman', 'set-piece-coach']) {
    const name = staffById(staff)!.name;
    const fired = m.events.chances.some((c) => c.side === 'atk' && !c.kept
      && (staff !== 'set-piece-coach' || c.ok)
      && c.mods.some((mod) => mod.kind === 'ability' && mod.why === name && mod.d > 0));
    if (fired) staffEvent(w, m.date, { staff, weight: 3, vars: {} });
  }
  if (staffAtWork(w.save, 'kit-man') && !slotsOpen(stageIn(w.season, tier)).includes('third')) {
    const third = kitsBySeason(w.save, m.season)[m.season]?.third;
    if (slotFor(m, Boolean(third)) === 'third') staffEvent(w, m.date, { staff: 'kit-man', weight: 3, vars: {} });
  }
}

/** After a match: morale moves with the result; chemistry counts the night (not a sick night); a former player may score. */
function afterNight(w: World, m: StoredMatch, sick: boolean, oppName: string, tier: Tier) {
  if (on2b(w.save, m.date)) matchStaffEvents(w, m, tier);
  w.save.morale = moraleAfter(w.save.morale, m.result);
  // Release 1 (R3 b-morale): two defeats in a row bring a dressing-room meeting. A scene, never a penalty.
  const played = [...w.past, ...w.matches].filter((x) => x.date <= m.date);
  if (meetingDue(played.map((x) => x.result)) && !w.news.some((n) => n.id === `${m.date}:meeting`))
    w.news.push({ id: `${m.date}:meeting`, date: m.date, kind: 'club', matchId: m.id, matchIds: played.slice(-2).map((x) => x.id), text: 'Dressing-room meeting after two defeats. The captain speaks first: no blame, one job each for the next match. Nothing is taken off anyone.' });
  if (!sick && !m.rotation && w.save.chemOn !== m.date && m.xi?.length) {
    const rot = rotationOf(w.save, w.bundles.values());
    w.save.chem = chemistryAfter(w.save.chem ?? {}, m.xi, rot.rules, formationFor(w.save.sheet, rot));
    w.save.chemOn = m.date;
  }
  const theirs = m.events.chances.filter((c) => c.side === 'def' && !c.ok);
  const agents = [...w.roster.values()].filter((p) => p.freeAgent?.club === m.opp);
  if (theirs.length && agents.length) {
    const p = agents[hashSeed(String(m.events.seed), 'agent') % agents.length];
    w.news.push({ id: `${m.id}:agent-goal`, date: m.date, kind: 'club', clubId: m.opp, matchId: m.id, text: `${p.name} scores against us for ${oppName}, ${theirs[0].minute}′. The buy-back clause is still open.` });
  }
}
/** Three youngsters for a season, at most one exercise, plus one per youth slot won in a trade. */
export function youthIntake(season: number, date: DayKey, extra = 0, academy = false): FbSquadRow[] {
  const r = rng(hashSeed('youth', String(season)));
  const picked = intake(YOUTH_POOL, r, true);
  const more = extra ? intake(YOUTH_POOL.filter((y) => !picked.includes(y) && y.kind === 'habit'), r, false).slice(0, extra) : [];
  return [...picked, ...more].map((y, i) => ({ id: `s${season}:y${i}`, kind: 'youth' as const, name: y.name, axis: y.axis, potential: (academy ? Math.min(5, y.potential + 1) : y.potential) as 3 | 4 | 5, what: y.what, exercise: y.kind === 'exercise', season, logged: [], status: 'growing' as const })).map((y) => ({ ...y, id: `${y.id}:${date}` }));
}
/** Season end: income in, dodgy sponsors may fold, offers arrive for open slots. */
function seasonMoney(w: World, date: DayKey, tables: Record<Tier, Row[]>, up: Partial<Record<Tier, string[]>>, nextTier: Tier) {
  const div = w.season.tierOf[OWN];
  // Income, prizes, sponsors and offers keep their six-step tables: a world-2 division reads its stage (spec §9).
  const tier = stageIn(w.season, div);
  const pos = tables[div].findIndex((r) => r.id === OWN) + 1;
  const promoted = Boolean(up[div]?.includes(OWN));
  const r = rng(hashSeed('money', String(w.save.season)));
  const live = (w.save.sponsors ?? []).filter((s) => w.save.season - s.since < s.seasons);
  const folded = live.filter((s) => s.risk === 'dodgy' && dodgyCollapse(r));
  folded.forEach((s) => w.news.push({ id: `${date}:fold:${s.slot}`, date, kind: 'club', text: `${s.brand} have folded. The ${s.slot} slot is open again.` }));
  w.save.sponsors = live.filter((s) => !folded.includes(s));
  const sponsorMoney = w.save.sponsors.reduce((t, s) => t + s.perSeason, 0);
  const done = doneBundles(w);
  const shop = (done.includes('shop-2') ? 0.1 : 0) + (done.includes('shop-3') ? 0.1 : 0);
  const capShare = w.save.moved ? (capacityOf(true, done) + stageCapacity(done)) / TENANT_CAPACITY : 1;
  // World 2: every season's money by two thirds, so the pace per real day is unchanged (owner, 15 Nov).
  const k = seasonMoneyScale(w.season);
  const m3 = (x: number) => Math.round(x * k * 1000) / 1000;
  // The congress's `solidarity`: a share of Crown League TV money passed down to every league club below, Brabo included.
  const solidarity = m3(solidarityMoney(div, rulesOf(w).solidarity, w.season.tierOf, lastDivision(w.season), (LEAGUE.income as unknown as Record<string, { tv: number }>)['1'].tv));
  // A quarter of a deal's first season came on signing (O41 letter A): the season's end pays the rest.
  const advance = Math.round(w.save.sponsors.reduce((t, s) => t + (s.advance?.season === w.save.season ? s.advance.amount : 0), 0) * 1000) / 1000;
  const total = m3(incomeFor(tier, pos, promoted, sponsorMoney, capShare * (1 + shop))) + solidarity - advance;
  const sponsorPaid = Math.round((m3(sponsorMoney) - advance) * 1000) / 1000;
  const prizeMoney = Math.round((total - sponsorPaid - solidarity) * 1000) / 1000;
  const reach = reachOf(w.season.continental, OWN);
  const cont = reach ? m3(contPrize(reach)) : 0;
  w.save.income = { season: w.save.season, lines: [{ name: 'TV, gate and prize money', amount: prizeMoney }, ...(solidarity ? [{ name: solidarity > 0 ? 'Solidarity money' : 'Solidarity money passed down', amount: solidarity }] : []), { name: advance ? 'Sponsors (the rest; a quarter came on signing)' : 'Sponsors', amount: sponsorPaid }, ...(cont ? [{ name: 'The Continental Cup', amount: cont }] : [])] };
  w.save.budget = Math.round((w.save.budget + total + cont) * 1000) / 1000;
  // The kit maker’s slot waits for the Kit sponsor tech (O40).
  w.save.offers = openOffers(w.save.sponsors, nextTier, (w.save.treeUser?.researched ?? []).some((x) => x.id === KIT_SPONSOR_TECH), r);
  if (tappedTalksOn(w.save, date)) {
    w.save.offers = w.save.offers.map((o) => ({ ...o, openedOn: addDays(date, 1) }));
  }
  const row = (LEAGUE.income as unknown as Record<string, { tv: number; gate: number }>)[String(tier)];
  return { gate: row.gate * capShare * k, tv: row.tv * k, sponsors: sponsorPaid, shop: row.gate * capShare * shop * k, continental: cont };
}
/** The desk's day folded into the world: research, growth, project days and tomorrow's column (desk/fold.ts). */
function deskDay(w: World, date: DayKey) {
  const eng = structuredClone(engineOf(w.save));
  const g = globeOf(w.save);
  const club: ClubWorld = { budget: w.save.budget, loans: g.loans, offers: w.save.offers ?? [], sponsors: w.save.sponsors ?? [], season: w.save.season, phase: w.save.phase };
  deskFold(w.save.desk, date, diceFrozen(w.save, w.h, date), { unspentBonus: perkValue(perksOfSave(w.save), 'unspent-research'), eng, squad: w.squad, bundles: w.bundles, needs: (id) => PROJECTS.find((p) => p.id === id)?.needs, news: w.news, club });
  w.save.tree = eng;
  // Fork 3: deals struck in talks (the market loan's own slot, sponsors signed on the terms reached).
  w.save.budget = club.budget;
  if (club.loans !== g.loans) w.save.globe = { ...g, loans: club.loans };
  if (club.offers !== (w.save.offers ?? [])) w.save.offers = club.offers;
  if (club.sponsors !== (w.save.sponsors ?? [])) w.save.sponsors = club.sponsors;
}
/** The season's rules: the usual, or the twists the congress passed before it (congress/congress.ts). */
const rulesOf = (w: World) => seasonRules(w.save.congress, w.season.id);
/** The congress sits as a new season begins, counting each club's vote. */
function congressSits(w: World, season: number, on: DayKey) {
  if ((w.save.congress ?? []).some((c) => c.season === season)) return;
  const clubs = [...w.clubs.values()].filter((c) => !c.folded && !c.pool).map((c) => c.id);
  const rel = relationSourceOf(w.save, [...w.past, ...w.matches]);
  const opinion = (club: string) => opinionOf(rel, club);
  const rec = sitCongress(season, on, clubs, opinion, w.save.ballot?.[season] ?? {});
  w.save.congress = [...(w.save.congress ?? []), rec];
  const said = rec.motions.map((m) => { const def = motionById(m.id)!; return `${m.passed ? def.passed : def.fell} (${m.for}–${m.against}).`; }).join(' ');
  w.news.push({ id: `${on}:congress`, date: on, kind: 'club', text: `The federation congress: ${said}` });
}
/** The cast's day: habit points, asks met, and research from `research-close` perks. Days before bonds began never count. */
function castDay(w: World, date: DayKey) {
  const eng = engineOf(w.save);
  const m = eng.days.find((d) => d.date === date)?.m ?? {};
  const before = w.save.bonds ?? emptyBonds(date);
  const held = perksHeld(bondsOf(w.save.desk, before));
  const { bonds, met } = bondDay(before, w.save.desk, date, m, eng.days);
  w.save.bonds = bonds;
  for (const a of met) {
    const who = castById(a.member)!;
    w.news.push({ id: `${date}:ask:${a.spend}`, date, kind: 'club', text: `${who.name}: ${who.asks[a.ask]?.thanks ?? 'Thank you.'}` });
  }
  const research = closeResearch(held, m);
  if (research) {
    const e = structuredClone(eng);
    e.earned += research;
    e.gains = [...e.gains, { on: date, n: research, why: 'desk' as const, note: 'The cast' }].slice(-60);
    w.save.tree = e;
  }
}
/** The world as the tree's hooks see it (store/tree.ts). */
const treeCtx = (w: World): TreeCtx => ({ recordingDay: w.recordingDay, h: w.h, save: w.save, season: w.season, bundles: w.bundles, news: w.news, clubs: w.clubs, matches: () => [...w.past, ...w.matches], staffEvent: (date, event) => staffEvent(w, date, event) });
export const contractsFor = (date: DayKey) => HABITS.map((h) => newContract(h.id, date));

// ---- The ground (Task 4.4) ----
const doneBundles = (w: World) => [...w.bundles.values()].filter((b) => b.done).map((b) => b.id);
function usualBedtime(w: World, date: DayKey): number | undefined {
  const xs: number[] = [];
  for (let d = addDays(date, -28); d < date; d = addDays(d, 1)) { const a = w.h.days.get(d)?.sleep?.asleep; if (a !== undefined) xs.push(bedOrder(a)); }
  if (xs.length < 7) return undefined;
  xs.sort((a, b) => a - b);
  return fromBedOrder(xs[Math.floor(xs.length / 2)]);
}
/** The 28 days before arrival, once, for the ground's bundles and the tree's projects open then (O42 finding 12). */
function creditArrivalIn(w: World) {
  const r = w.save.redrawn;
  if (!r?.on || r.converted || w.save.arrivalCredit) return;
  const g = { tier: stageIn(w.season, w.season.tierOf[OWN]), moved: Boolean(w.save.moved), done: doneBundles(w), budget: w.save.budget };
  const open = BUNDLES.filter((b) => isOpen(b, g) && !w.bundles.get(b.id)?.done);
  creditArrival(treeCtx(w), {
    add: (d) => {
      const counts = dayCounts({ input: axisInputFor(w.h, d), medsKept: medsTaken(w.h, d), youthDays: 0, usualBedtime: usualBedtime(w, d) });
      for (const b of open) {
        const cur = w.bundles.get(b.id) ?? { id: b.id, progress: {} };
        w.bundles.set(b.id, { ...bundleDay(b, cur, counts, -1, d).state, credit: r.on });
      }
    },
  });
}
/** Every day: open bundles take the day's totals; a finished one is paid for and opens from the next match. */
function groundDay(w: World, date: DayKey, input: ReturnType<typeof axisInputFor>) {
  if (on2b(w.save, date)) return buildDay(w, date);
  const done = doneBundles(w);
  const g = { tier: stageIn(w.season, w.season.tierOf[OWN]), moved: Boolean(w.save.moved), done, budget: w.save.budget };
  const youthDays = w.squad.filter((y) => (y.status === 'growing' || y.status === 'promoted') && youthDone(w, y, date)).length;
  const counts = dayCounts({ input, medsKept: medsTaken(w.h, date), youthDays, usualBedtime: usualBedtime(w, date) });
  for (const b of BUNDLES) {
    if (!isOpen(b, g)) continue;
    const cur = w.bundles.get(b.id) ?? { id: b.id, progress: {} };
    const { state, spent } = bundleDay(b, cur, counts, w.save.budget, date);
    w.bundles.set(b.id, state);
    if (!state.done) continue;
    w.save.budget = Math.round((w.save.budget - spent) * 1000) / 1000;
    g.done = [...g.done, b.id];
    buildingFinished(w, date, b.id, b.name, b.effect);
  }
}

function buildDay(w: World, date: DayKey) {
  const builds = w.save.builds ?? { queue: [] };
  if (!builds.current && builds.queue.length === 0) return;
  const result = buildNight(builds, w.bundles, w.save.budget, date, strongDay(w.save, w.h, date));
  w.save.builds = result.state;
  w.bundles = result.bundles;
  w.save.budget = result.budget;
  if (result.finished) {
    const p = projectById(result.finished)!;
    buildingFinished(w, date, p.id, p.name, p.reward);
  }
  if (result.waiting !== undefined && result.waiting !== builds.waiting) {
    const p = projectById(builds.current ?? builds.queue[0])!;
    w.news.push({ id: `${date}:wait:${p.id}`, date, kind: 'club', text: `${p.name} is waiting for ${buildPrice(result.waiting)}.` });
  }
}

/** Season income arrives after groundDay. Only a blocked head is eligible for a second attempt tonight. */
function startFundedBuild(w: World, date: DayKey) {
  const builds = w.save.builds;
  if (!on2b(w.save, date) || !builds?.waiting || builds.current) return;
  const head = projectById(builds.queue[0]);
  if (head && buildShortfall(head, w.save.budget) === 0) buildDay(w, date);
}

function buildingFinished(w: World, date: DayKey, id: string, name: string, effect: string) {
  if (id === 'physio') w.save.physioRoom = true;
  w.save.openings = [...(w.save.openings ?? []), id];
  w.news.push({ id: `${date}:built:${id}`, date, kind: 'club', text: `${name} is built. ${effect}` });
}
/** Once a season, while tenants, the first home league match of one week is played as if away. */
function lockedOutTonight(w: World, plan: DayPlan, date: DayKey): boolean {
  if (w.save.moved || plan.kind !== 'league' || (w.save.lockedOut ?? []).includes(w.save.season)) return false;
  // Choose one of the season’s four weeks.
  const week = 1 + (hashSeed('locked', String(w.save.season)) % 4);
  if (Math.ceil(plan.day / 7) !== week) return false;
  w.save.lockedOut = [...(w.save.lockedOut ?? []), w.save.season];
  w.news.push({ id: `${date}:locked`, date, kind: 'back', text: 'Locked out! The landlords say the good dressing room is “unavailable”. Brabo change in the corridor and play tonight as if away.' });
  return true;
}
// The landlords raise the rent the first season Brabo go up a division.
function tenancyAtSeasonEnd(w: World, date: DayKey, wentUp: boolean) {
  if (!w.save.moved && !w.save.rentRaised && wentUp) {
    w.save.rentRaised = true;
    w.save.budget = Math.round((w.save.budget - 0.02) * 1000) / 1000;
    w.news.push({ id: `${date}:rent`, date, kind: 'back', text: `Rent rise! ${clubById(LANDLORDS_2).name} put the rent up the season their tenants go up a division. €20k a season, and a lot of muttering.` });
  }
  if (!w.save.moved && w.save.moveAtBreak && doneBundles(w).includes('kaai-stand')) {
    w.save.moved = true;
    w.save.moveAtBreak = false;
    w.save.openings = [...(w.save.openings ?? []), 'moving-day'];
    w.news.push({ id: `${date}:farewell`, date, kind: 'club', text: `Farewell, ${homeGround(false)}. Moving day: next season starts at Kaai 42.` });
  }
}

// ---- The World Cup (Task 5.3) ----
/** Called up: play for your country on group day 1 (a double-header) and day 2. Otherwise you follow it as news. */
function worldCupDay(w: World, date: DayKey, plan: DayPlan, auto: boolean) {
  const country = w.save.wcCountry ? NATIONS.find((n) => n.id === w.save.wcCountry) : undefined;
  const seed = `wc:${w.save.season}`;
  const wc = worldCupGroups(NATIONS, rng(hashSeed('wc', String(w.save.season))), country?.id);
  const dayNo = w.save.day;
  const day = wc.days[dayNo - 1];
  const label = `World Cup, ${day?.label ?? `day ${dayNo}`}`;
  const all = [...w.past, ...w.matches];
  // The player's own World Cup results, from Brabo's stored matches (Brabo stands in for the nation).
  const own = (d: number, opp: string) => all.find((m) => m.comp === 'worldcup' && m.season === w.save.season && m.opp === nationId(opp) && m.round === `World Cup, ${wc.days[d - 1].label}`)?.result;
  const ties = dayNo <= 2 ? day?.matches ?? [] : worldCupRun(wc, NATIONS, seed, dayNo - 1, country?.id, own).next;
  const avg = averageOf(all.filter((m) => !m.rotation && m.date > addDays(date, -28) && m.date < date).map((m) => m.values));
  const avg28 = AXES.reduce((t, a) => t + avg[a], 0) / AXES.length;
  const called = Boolean(country) && calledUp(avg28, country!.strength);
  const mine = country ? ties.filter(([a, b]) => a === country.id || b === country.id) : [];
  if (called) mine.slice(0, 2).forEach(([a, b], i) => brabo(w, date, { ...plan, round: label }, 'worldcup', OWN, nationId(a === country!.id ? b : a), auto, label, dayNo === 1 ? ((i + 1) as 1 | 2) : undefined, true));
  const name = (id: string) => NATIONS.find((n) => n.id === id)?.name ?? id;
  const after = worldCupRun(wc, NATIONS, seed, dayNo, country?.id, own);
  const lines: string[] = [];
  if (!country) lines.push('You follow it from the sofa. Pick a country in settings to be in with a shout.');
  else if (mine.length && !called) lines.push(`${name(country.id)} play without you: ${avg28.toFixed(1)} of the ${nationBar(country.strength).toFixed(1)} a call-up needs.`);
  else if (!mine.length) {
    // Not in today's ties: day 2 is the group's other match; from day 3 it means they are out.
    lines.push(dayNo === 2 ? `${name(country.id)} rest today; their group finishes without them.` : `${name(country.id)} are out. You follow the rest from the sofa.`);
  }
  if (dayNo === 2) {
    const through = after.tables.some((t) => t.slice(0, 2).includes(country?.id ?? ''));
    if (country) lines.push(through ? `${name(country.id)} are through to the last 32.` : `${name(country.id)} go out in the group.`);
  }
  if (after.winner) lines.push(`${name(after.winner)} win the World Cup.`);
  const text = lines.filter(Boolean).join(' ');
  if (text) w.news.push({ id: `${date}:wc`, date, kind: 'world', text: `The World Cup, ${day?.label ?? `day ${dayNo}`}. ${text}` });
}

// ---- The Continental Cup and the Club World Cup ----
/** One continental night, the second match of a league night's double-header. */
function continentalNight(w: World, date: DayKey, plan: DayPlan, auto: boolean, before: number) {
  const c = w.season.continental;
  const night = plan.cont;
  if (!c || !night) return;
  const leg = (before + 1) as 1 | 2;
  if (night.stage === 'phase') {
    const results: Played[] = [];
    let held = false;
    for (const [h, a] of c.rounds[night.round - 1] ?? []) {
      const round = `${CONT_NAME}, league phase ${night.round} of 8`;
      const braboIn = h === OWN || a === OWN;
      const mine = braboIn ? braboW(w, date, plan, 'continental', h, a, auto, round, leg) : null;
      if (braboIn && !mine) { held = true; continue; } // waiting: it joins the table when the match is finished (settle)
      results.push({ home: h, away: a, score: mine ? mine.score : otherResult(w, date, 'continental', h, a, 'ct') });
    }
    c.results[night.round - 1] = results;
    if (night.round === 8 && !held) contPhaseEnd(w, date);
    return;
  }
  if (!c.ko) return;
  const ri = night.stage === 'qf' ? 0 : night.stage === 'sf' ? 1 : 2;
  c.ko = koRound(w, date, plan, auto, c.ko, ri, 'continental', leg);
  contKoDone(w, date);
}
/** The league phase is complete: the knockouts are drawn from the table. */
function contPhaseEnd(w: World, date: DayKey) {
  const c = w.season.continental!;
  c.ko = koFromTable(c);
  const table = phaseTable(c);
  const pos = table.findIndex((r) => r.id === OWN) + 1;
  if (pos) w.news.push({ id: `${date}:ct:phase`, date, kind: 'club', text: pos <= 8 ? `${ordinalOf(pos)} in the league phase: Brabo United are in the Continental Cup quarter-finals.` : `${ordinalOf(pos)} in the league phase. The Continental Cup ends there for Brabo United.` });
}
/** The Continental Cup final is decided. */
function contKoDone(w: World, date: DayKey) {
  const ko = w.season.continental?.ko;
  if (!ko?.winner) return;
  const won = ko.winner === OWN;
  if (won) w.save.eventState = { ...w.save.eventState, clubWorldDue: true };
  w.news.push({ id: `${date}:ct:winner`, date, kind: won ? 'club' : 'world', clubId: ko.winner, text: won ? 'Brabo United win the Continental Cup! The Club World Cup is next.' : `${clubById(ko.winner).name} win the Continental Cup.` });
}
const ordinalOf = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
/** Play one knockout round of a bracket: Brabo's tie for real, the rest simulated, drawn ties on penalties. */
function koRound(w: World, date: DayKey, plan: DayPlan, auto: boolean, b: Bracket, ri: number, comp: Comp, leg?: 1 | 2): Bracket {
  const r = b.rounds[ri];
  const neutral = r.name === 'Final' || comp === 'clubworld';
  const res: Record<string, { score: [number, number]; pens?: [number, number] }> = {};
  for (const t of r.ties) {
    if (!t.away || t.winner) continue;
    let score: [number, number], pens: [number, number] | undefined;
    if (t.home === OWN || t.away === OWN) {
      const m = braboW(w, date, plan, comp, t.home, t.away, auto, `${b.name}, ${r.name}`, leg, neutral);
      if (!m) continue; // waiting: the tie is decided when the match is finished (settle)
      score = m.score; pens = m.pens;
    } else {
      score = otherResult(w, date, comp, t.home, t.away, `${b.id}:${ri}`, neutral, true);
      if (score[0] === score[1]) pens = penalties(rating(w, t.home), rating(w, t.away), rng(hashSeed(date, 'pens', t.home, t.away)));
    }
    res[`${t.home}-${t.away}`] = { score, pens };
  }
  return advance(b, ri, res);
}
/** The Club World Cup over four event days: quarter-final, semi-final, a third night, the final. Brabo play every night. */
function clubWorldDay(w: World, date: DayKey, plan: DayPlan, auto: boolean) {
  const day = w.save.day;
  if (!w.season.clubworld) w.season.clubworld = newClubWorld(w.save.season, worldOf(w.season));
  let b = w.season.clubworld;
  const label = (x: string) => `${CWC_NAME}, ${x}`;
  const inRound = (ri: number) => b.rounds[ri]?.ties.some((t) => t.home === OWN || t.away === OWN);
  const champs = WORLD_CHAMPS_2.map((c) => c.id);
  const friendly = (why: string) => {
    const met = new Set([...w.matches, ...w.past].filter((m) => m.comp === 'clubworld' || m.round?.startsWith(CWC_NAME)).map((m) => m.opp));
    const opp = pick(rng(hashSeed(date, 'cwc-friendly')), champs.filter((id) => !met.has(id)).length ? champs.filter((id) => !met.has(id)) : champs);
    brabo(w, date, plan, 'friendly', OWN, opp, auto, label(why));
  };
  if (day === CWC_DAYS.qf) b = koRound(w, date, plan, auto, b, 0, 'clubworld');
  else if (day === CWC_DAYS.sf) {
    const out = !inRound(1);
    b = koRound(w, date, plan, auto, b, 1, 'clubworld');
    if (out) friendly('a friendly');
  } else if (day === CWC_DAYS.third) {
    const semis = b.rounds[1].ties;
    const lostSemi = semis.find((t) => (t.home === OWN || t.away === OWN) && t.winner !== OWN);
    if (lostSemi) brabo(w, date, plan, 'clubworld', OWN, semis.map((t) => (t.winner === t.home ? t.away! : t.home)).find((id) => id !== OWN)!, auto, label('third-place match'), undefined, true);
    else friendly(inRound(2) ? 'a warm-up before the final' : 'a friendly');
  } else if (day === CWC_DAYS.final) {
    const out = !inRound(2);
    b = koRound(w, date, plan, auto, b, 2, 'clubworld');
    if (out) friendly('a friendly');
    if (b.winner) w.news.push({ id: `${date}:cwc:winner`, date, kind: b.winner === OWN ? 'club' : 'world', clubId: b.winner, text: b.winner === OWN ? 'Brabo United are champions of the world.' : `${clubById(b.winner).name} win the Club World Cup.` });
  }
  w.season.clubworld = b;
}

/** A night out logged as ranges plays Fuel on slightly wider dice (l-away); 0 on an exact day. */
export function nightOutSpread(h: Pick<Health, 'ranges'>, date: DayKey, targets: Targets): number {
  const r = h.ranges?.get(date);
  return r ? fuelSpread(r, targets, fuelScore) : 0;
}
