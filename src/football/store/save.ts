// Founding the club, settings and choices.
import { oneBrandEach, SIGNING_SHARE } from '../money';
import { seasonMoneyScale } from '../pyramid/shape';
import { tappedTalksOn } from '../market/talks';
import { db } from '../../db/db';
import { addDays, dayOfLogging, weekStart } from '../../domain/dates';
import { pressHeadline } from '../news';
import type { DayKey } from '../../domain/dates';
import { clubById, CLUBS, rememberClubs, RIVAL_2 } from '../data/load';
import { giftedBundles, redrawSave } from '../pyramid/redraw';
import { stageOf } from '../pyramid/shape';
import { placeBrabo } from './redraw';
import { fillSlots, SLOTS } from '../oldSelves';
import { ANTIGOON } from '../rivals';
import { BUILT_INS } from '../data/abilities';
import { equip, type HabitId } from '../squad';
import { bidFor, letRun, renew } from '../contracts';
import type { Offer, Slot } from '../money';
import type { Axis } from '../types';
import { loadHealth } from './gather';
import { factsFor } from './lines';
import { contractsFor, monthsFromHealth, youthIntake } from './play';
import { newSeason, newSeason2, OWN } from './season';
import { rebuildPlayers } from './players';
import type { CrestOpt, FbClub, FbSave } from './tables';
import type { YouthLink } from '../players/youth';

export const FB_TABLES = ['fbSave', 'fbClubs', 'fbMatches', 'fbSeasons', 'fbSquad', 'fbNews', 'fbBundles', 'fbPlayers'] as const;
export const getSave = () => db.fbSave.get('save');

/** Seeds the pyramid, builds the Old Selves from Health's past months, and starts Season 1 on `date`. */
/**
 * A new club. `world: 2` (owner, 15 Nov: what the app's founding uses) founds it straight into the real world, placed
 * by its nights like the move, with its stage's unlocks; without it, the old world (kept for tests and old fixtures).
 */
export async function foundClub(date: DayKey, choices: { shirt: string; crest: CrestOpt; captain?: Axis; world?: 2 }): Promise<void> {
  if (choices.world === 2) return foundClub2(date, choices);
  const h = await loadHealth();
  const olds = fillSlots(monthsFromHealth(h, date), SLOTS);
  const clubs: FbClub[] = CLUBS.map((c) => {
    const o = olds.find((x) => x.id === c.id);
    return { id: c.id, tier: o?.tier ?? c.tier, rating: o?.rating ?? c.rating ?? 40, style: c.style, old: o };
  });
  const save: FbSave = {
    id: 'save', founded: date, season: 1, phase: 'season', day: 1, eventState: { used: [], clubWorldDue: false },
    captain: choices.captain, captains: choices.captain ? [choices.captain] : [], slots: ['armband', 'second-wind', 'stack'], earned: [],
    budget: 0.05, buzz: true, crest: { step: 1, opt: choices.crest }, shirt: choices.shirt,
    rivals: [{ clubId: ANTIGOON, how: 'legend', since: date }], met: [], physioRoom: false, awakenings: {}, firstRunDone: true,
    contracts: contractsFor(date), sold: [], sponsors: [], offers: [], staff: [],
    crestHistory: [{ step: 1, opt: choices.crest, season: 1 }], engine: 2, fog: { since: date, old: [] },
  };
  // Engine 2 from day one: every logged habit is already a player, rated from its history up to founding.
  const { players } = rebuildPlayers(h, save, [], [], addDays(date, -1), () => '');
  await db.transaction('rw', FB_TABLES.map((t) => db.table(t)), async () => {
    for (const t of FB_TABLES) await db.table(t).clear();
    await db.fbClubs.bulkPut(clubs);
    rememberClubs(clubs);
    await db.fbSeasons.put(newSeason(1, date, clubs));
    await db.fbSave.put(save);
    await db.fbSquad.bulkPut(youthIntake(1, date));
    if (players.length) await db.fbPlayers.bulkPut(players);
  });
}
async function foundClub2(date: DayKey, choices: { shirt: string; crest: CrestOpt; captain?: Axis }): Promise<void> {
  const h = await loadHealth();
  const base = clubById(OWN);
  const { division, clubs, placing } = await placeBrabo(date, { id: OWN, style: base.style, rating: base.rating ?? 40 });
  const vs = clubs.filter((c) => c.tier === division && !c.pool && !c.folded && c.id !== OWN).map((c) => c.id);
  const fresh: FbSave = {
    id: 'save', founded: date, season: 1, phase: 'season', day: 1, eventState: { used: [], clubWorldDue: false },
    captain: choices.captain, captains: choices.captain ? [choices.captain] : [], slots: ['armband', 'second-wind', 'stack'], earned: [],
    budget: 0.05, buzz: true, crest: { step: 1, opt: choices.crest }, shirt: choices.shirt,
    rivals: [], met: [], physioRoom: false, awakenings: {}, firstRunDone: true,
    contracts: contractsFor(date), sold: [], sponsors: [], offers: [], staff: [],
    crestHistory: [{ step: 1, opt: choices.crest, season: 1 }], engine: 2, fog: { since: date, old: [] },
  };
  const { save: placed, gifts } = redrawSave(fresh, {
    on: date, season: 1, stage: stageOf(division), exists: () => true, rival: RIVAL_2, done: [],
    record: { division, rate: placing.rates[division] ?? { w: 0, d: 0, l: 0, n: 0 }, nights: placing.nights, short: placing.short, vs, founding: { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 } },
  });
  // A founding plays from its first day, as the old world's did: nothing played yet.
  const save: FbSave = { ...placed, lastPlayed: undefined };
  const { players } = rebuildPlayers(h, save, [], [], addDays(date, -1), () => '');
  await db.transaction('rw', FB_TABLES.map((t) => db.table(t)), async () => {
    for (const t of FB_TABLES) await db.table(t).clear();
    await db.fbClubs.bulkPut(clubs);
    await db.fbSeasons.put(newSeason2(1, date, clubs));
    await db.fbBundles.bulkPut(giftedBundles(gifts.buildings, date));
    await db.fbSave.put(save);
    await db.fbSquad.bulkPut(youthIntake(1, date));
    if (players.length) await db.fbPlayers.bulkPut(players);
  });
  rememberClubs(clubs);
}

export async function setFbSetting<K extends 'buzz' | 'wcCountry' | 'ownSponsor' | 'captain' | 'slots' | 'lowLog' | 'matchSound'>(k: K, v: FbSave[K]) {
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    if (!s) return;
    const next = { ...s, [k]: v };
    await db.fbSave.put(next);
  });
}
export async function resetFootball() {
  await db.transaction('rw', FB_TABLES.map((t) => db.table(t)), async () => { for (const t of FB_TABLES) await db.table(t).clear(); });
}
/** Tonight has shown what the assistant did: the notices are done with. */
export async function clearNotices() {
  await db.transaction('rw', db.fbSave, async () => {
    const save = await db.fbSave.get('save');
    if (!save?.notices?.length) return;
    const next = { ...save };
    delete next.notices;
    await db.fbSave.put(next);
  });
}
export async function markWatched(id: string) {
  await db.fbMatches.update(id, { watched: true });
}

/** Skip on the morning's lead match (finding 2, O42): every Brabo match of that night is marked seen, cup ties too. How it ended ('assistant', 'watched') is left alone. */
export async function markNightWatched(date: DayKey) {
  await db.fbMatches.where('date').equals(date).modify((m) => { if (m.home === OWN || m.away === OWN) { m.watched = true; if (m.ended === undefined) m.ended = 'skipped'; } });
}

/** Skip on one match: only that match is marked seen (an unseen assistant-finished match of the same night stays unseen). How it ended is left alone. */
export async function markMatchWatched(id: string) {
  await db.fbMatches.where('id').equals(id).modify((m) => { m.watched = true; if (m.ended === undefined) m.ended = 'skipped'; });
}

/** The answer picked at the press conference becomes tomorrow's back page (one answer per match). */
export async function answerPress(matchId: string, i: 0 | 1 | 2): Promise<string | undefined> {
  return db.transaction('rw', [db.fbNews, db.fbMatches, db.fbSeasons], async () => {
    const q = await db.fbNews.get(`${matchId}:press`);
    const m = await db.fbMatches.get(matchId);
    if (!q?.lineId || !m || q.answered !== undefined) return undefined;
    const tier = (await db.fbSeasons.get(m.season))?.tierOf.bra ?? 6;
    const facts = factsFor(m, tier, 1, 'press');
    const headline = pressHeadline(q.lineId, i, facts);
    if (!headline) return undefined;
    await db.fbNews.put({ ...q, answered: i });
    await db.fbNews.put({ id: `${matchId}:back`, date: addDays(m.date, 1), kind: 'back', text: headline, lineId: q.lineId, matchId });
    return headline;
  });
}

/** The season-end screens for this season have been seen. */
export async function markSeasonSeen(season: number) {
  await db.fbSave.update('save', { seenSeasonEnd: season });
}

/** This week's captain. Picking the same one as last week restarts the Harmony count. */
export async function setCaptain(axis: Axis, now = Date.now()) {
  const week = weekStart(dayOfLogging(now));
  await editSave((s) => {
    if (s.captain === axis) return s;
    // One captain per week: a second pick in the same week replaces that week's pick.
    const same = s.captainWeek === week && s.captains.length > 0;
    return { ...s, captain: axis, captainWeek: week, captains: [...(same ? s.captains.slice(0, -1) : s.captains), axis] };
  });
}
/** Put an owned ability in slot 0–2. A fourth slot is refused. */
export async function equipAbility(id: string, slot: number) {
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    if (!s) return;
    const owned = [...BUILT_INS.map((b) => b.id), ...s.earned.map((e) => e.id)];
    const slots = equip(s.slots, id, slot, owned);
    if (slots !== s.slots) await db.fbSave.put({ ...s, slots });
  });
}
/** The newest awakening has been shown. */
export async function markAwakeSeen(n: number) {
  await db.fbSave.update('save', { awakeSeen: n });
}

async function editSave(f: (s: FbSave) => FbSave | undefined) {
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    const next = s && f(s);
    if (next) await db.fbSave.put(next);
  });
}
const onContract = (s: FbSave, habit: HabitId, f: (c: NonNullable<FbSave['contracts']>[number]) => NonNullable<FbSave['contracts']>[number]) =>
  ({ ...s, contracts: (s.contracts ?? []).map((c) => (c.habit === habit ? f(c) : c)) });

/** The renewal tap on a contract that's due. */
export const renewContract = (habit: HabitId, today: DayKey) =>
  editSave((s) => onContract(s, habit, (c) => (c.state === 'due' ? renew(c, today) : c)));
/** Keep a due or listed habit on the same terms for four more weeks. */
export const keepHabit = (habit: HabitId, today: DayKey) =>
  editSave((s) => onContract(s, habit, (c) => (c.state !== 'running' ? letRun(c, today) : c)));
/** Sell a listed habit. Football stops tracking it; its matches stay; Health's own settings are never touched. */
export const sellHabit = (habit: HabitId) =>
  editSave((s) => {
    const c = (s.contracts ?? []).find((x) => x.habit === habit);
    if (!c || c.state !== 'listed') return undefined;
    const { fee } = bidFor(habit, s.season);
    return {
      ...s,
      contracts: (s.contracts ?? []).filter((x) => x.habit !== habit),
      sold: [...(s.sold ?? []), habit],
      budget: fee.kind === 'money' ? Math.round((s.budget + fee.amount) * 1000) / 1000 : s.budget,
      youthSlots: (s.youthSlots ?? 0) + (fee.kind === 'youth' ? 1 : 0),
      staff: fee.kind === 'staff' ? [...(s.staff ?? []), fee.role] : s.staff,
    };
  });
/** Sign an offer: it fills its slot from the coming season when signed between seasons, else from this one. */
export const acceptOffer = (o: Offer) =>
  editSave((s) => {
    if (tappedTalksOn(s, dayOfLogging(Date.now()))) return;
    const since = s.phase === 'event' ? s.season + 1 : s.season;
    // A quarter of the first season's money on the day (O41 letter A), at the season's scale; the rest at its end.
    const advance = Math.round(o.perSeason * seasonMoneyScale(s) * SIGNING_SHARE * 1000) / 1000;
    const sponsors = [...(s.sponsors ?? []).filter((x) => x.slot !== o.slot || o.slot === 'partner'), { ...o, since, advance: { season: since, amount: advance } }];
    // One brand, one place (finding 9, O42): its other offers go, and a slot just filled takes no more.
    const offers = oneBrandEach((s.offers ?? []).filter((x) => x.brand !== o.brand && (x.slot !== o.slot || (o.slot === 'partner' && sponsors.filter((y) => y.slot === 'partner').length < 3))), sponsors);
    return { ...s, sponsors, offers, budget: Math.round((s.budget + advance) * 1000) / 1000, signed: { brand: o.brand, slot: o.slot, perSeason: o.perSeason, seasons: o.seasons, advance, since, risk: o.risk, line: o.line } };
  });
/** The signing moment has been seen. */
export const markSigningSeen = () => editSave((s) => (s.signed ? { ...s, signed: undefined } : undefined));
/** Your own sponsor, typed in, in any slot. */
export const setOwnSponsor = (name: string, slot: Slot) =>
  editSave((s) => (name.trim() ? { ...s, ownSponsor: { name: name.trim().slice(0, 40), slot } } : { ...s, ownSponsor: undefined }));

/** Launch day: pick a design for a slot, for the coming season. */
export const pickKit = (season: number, slot: 'home' | 'away' | 'third', id: string) =>
  editSave((s) => ({ ...s, kits: [...(s.kits ?? []).filter((k) => !(k.season === season && k.slot === slot)), { season, slot, id }] }));
export const setSponsorStyle = (sp: 'A' | 'B' | 'C' | 'R') => editSave((s) => ({ ...s, sponsorStyle: sp }));
/** The crest level-up: one of five new options, or keep the old crest. */
export const levelUpCrest = (opt: CrestOpt | 'keep') =>
  editSave((s) => {
    const step = s.crestPending;
    if (!step) return undefined;
    const history = [...(s.crestHistory ?? []), { step, opt, season: s.season }];
    return { ...s, crestPending: undefined, crestHistory: history, crest: opt === 'keep' ? s.crest : { step, opt } };
  });

/** Book moving day for the next season break (once the Kaai Stand is built). */
export const bookMove = (on: boolean) => editSave((s) => ({ ...s, moveAtBreak: on }));
/** An opening night has been shown. */
export const markOpened = (id: string) => editSave((s) => ({ ...s, openings: (s.openings ?? []).filter((x) => x !== id) }));

/** A rival's birth moment has been shown. */
export const markRivalSeen = (id: string) => editSave((s) => ({ ...s, rivalMoments: (s.rivalMoments ?? []).filter((x) => x !== id) }));

/** A card moment has been played (tap to break, reissue): it stops waiting. */
export async function seeMoment(playerId: string) {
  await db.transaction('rw', db.fbPlayers, async () => {
    const p = await db.fbPlayers.get(playerId);
    if (p && p.moments.some((m) => !m.seen)) await db.fbPlayers.put({ ...p, moments: p.moments.map((m) => ({ ...m, seen: true })) });
  });
}
/** The bedtime the Rest players and the youngsters' growth count against, in minutes after midnight; undefined = usual. */
export async function setBedtime(min: number | undefined) {
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    if (s) await db.fbSave.put({ ...s, bedtime: min });
  });
}
/** Ties a youngster to a real habit (spec §9.2 step 2); only days of that habit count from now on. */
export async function linkYouth(id: string, link: YouthLink | undefined) {
  await db.transaction('rw', db.fbSquad, async () => {
    const y = await db.fbSquad.get(id);
    if (y && y.status === 'growing') await db.fbSquad.put({ ...y, link, sessions: [], growth: y.growth ?? 0, grown: y.grown ?? [], logged: [] });
  });
}

/**
 * League pace (O36): the settings switch. On plays three league matchdays for each day from today's logging day, for
 * this season only. Off before any of them were played forgets it; off afterwards stops it after the last day played.
 */
export async function setLeaguePace(on: boolean, today: DayKey = dayOfLogging(Date.now())): Promise<void> {
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    if (!s || s.phase !== 'season') return;
    const next = { ...s };
    // A day already played keeps its pace: the switch counts from the first day not yet played.
    const first = s.lastPlayed && s.lastPlayed >= today ? addDays(s.lastPlayed, 1) : today;
    if (on) next.pace = { season: s.season, from: first };
    else if (!s.pace || s.pace.season !== s.season || !s.lastPlayed || s.lastPlayed < s.pace.from) delete next.pace;
    else next.pace = { ...s.pace, to: s.lastPlayed };
    await db.fbSave.put(next);
  });
}
