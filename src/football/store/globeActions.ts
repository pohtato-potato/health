// Taps on the world, and the reads its screens use. Taps write save.globeUser (a user key in play.ts) or a youngster's
// row; play.ts keeps a trialist tied by a tap while days play.
import { worldOf } from '../pyramid/shape';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { getSettings, patchSettings } from '../../db/actions';
import { addDays, dayOfLogging, type DayKey } from '../../domain/dates';
import { clubById, rememberClubs } from '../data/load';
import { breakDue, BREAK_DAYS, callUps, loggedOn } from '../globe/duty';
import { daysLeft, loanById, loansWaiting } from '../globe/loans';
import { sleepWeek, academyFull, type SleepWeek } from '../globe/trials';
import { emptyGlobeUser, type DutyRow, type GlobeEngine, type GlobeUser, type LoanStay } from '../globe/types';
import { opponentFor } from '../opponent';
import type { ScoutLine } from '../globe/scout';
import type { VideoReport } from '../globe/video';
import { loanOutIds } from '../world/former';
import { academyList, placesOf } from '../players/places';
import type { YouthLink } from '../players/youth';
import type { FbPlayer } from '../players/types';
import { loadHealth, type Health } from './gather';
import { globeOf, globeRules, globeUserOf, loansOn, scoutFor, videoFor, type GlobeRules } from './globe';
import { on2b } from './switch2b';
import { userOf } from './tree';
import type { FbBundle, FbSave, FbSquadRow, StoredMatch } from './tables';
import type { Fixture } from './tonight';

async function editUser(f: (u: GlobeUser, s: FbSave) => GlobeUser | undefined) {
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    if (!s) return;
    const next = f(s.globeUser ?? emptyGlobeUser(), s);
    if (next) await db.fbSave.put({ ...s, globeUser: next });
  });
}
/** A loan's arrival moment was seen. */
export const seeLoan = (key: string) => editUser((u) => (u.seenLoans.includes(key) ? undefined : { ...u, seenLoans: [...u.seenLoans, key].slice(-40) }));
/** An icon loan's farewell scene was seen. */
export const seeFarewell = (key: string) => editUser((u) => ((u.seenFarewells ?? []).includes(key) ? undefined : { ...u, seenFarewells: [...(u.seenFarewells ?? []), key].slice(-40) }));
/** Days a farewell stays on offer after the loan has gone. */
export const FAREWELL_DAYS = 14;
/** Icon loans that have gone home (until before today) within the last 14 days and whose farewell hasn't been seen (newest first). */
export const farewellsFor = (stays: LoanStay[], u: GlobeUser, today: DayKey): LoanStay[] =>
  stays.filter((s) => loanById(s.loan)?.tier === 'icon' && s.until < today && s.until > addDays(today, -FAREWELL_DAYS) && !(u.seenFarewells ?? []).includes(s.key))
    .sort((a, b) => (a.until < b.until ? 1 : a.until > b.until ? -1 : 0));
/** The trial day's reveal was seen. */
export const seeTrials = (on: DayKey) => editUser((u) => (u.seenTrials && u.seenTrials >= on ? undefined : { ...u, seenTrials: on }));

/** Tie a trialist to a real habit (spec §9.2 step 2): it joins the academy if a place is free. */
export async function tieTrialist(id: string, link: YouthLink): Promise<boolean> {
  let ok = false;
  await db.transaction('rw', db.fbSquad, db.fbSave, db.fbBundles, async () => {
    const [y, s, bundles, squad] = [await db.fbSquad.get(id), await db.fbSave.get('save'), await db.fbBundles.toArray(), await db.fbSquad.toArray()];
    if (!y || !s || y.status !== 'trial') return;
    if (academyFull(squad, globeRules(s, bundles).academy)) return;
    await db.fbSquad.put({ ...y, status: 'growing', link, sessions: [], growth: 0, grown: [], logged: [], trialUntil: undefined });
    ok = true;
  });
  return ok;
}
/**
 * Tie a trialist to the habit he came suggesting (finding 35, O42): it joins the checklist as a new daily habit, one
 * tick a day, and he is tied to it. False when the academy is full or he is not on trial.
 */
export async function tieToOwnHabit(id: string): Promise<boolean> {
  const y = await db.fbSquad.get(id);
  if (!y || y.status !== 'trial' || y.exercise) return false;
  const name = y.what.replace(/^./, (c) => c.toUpperCase()).slice(0, 60);
  const have = (await getSettings()).checklist.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const itemId = have?.id ?? `habit-${y.id.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
  if (!have) await patchSettings((s) => ({ checklist: [...s.checklist, { id: itemId, name, slots: ['Any time'], active: true }] }));
  else if (!have.active) await patchSettings((s) => ({ checklist: s.checklist.map((c) => (c.id === itemId ? { ...c, active: true } : c)) }));
  return tieTrialist(id, { kind: 'habit', id: itemId });
}
/** Let a trialist go: no penalty, the door stays open. */
export async function letTrialistGo(id: string, on: DayKey = dayOfLogging(Date.now())) {
  await db.transaction('rw', db.fbSquad, async () => {
    const y = await db.fbSquad.get(id);
    if (y && y.status === 'trial') await db.fbSquad.put({ ...y, status: 'left', leftOn: on });
  });
}

export interface BreakView { n: 1 | 2; day: number; rows: (Pick<DutyRow, 'player' | 'name' | 'nation' | 'days'> & { today: boolean })[] }
/** The international break the next day to play belongs to, with its call-ups and the days each was logged. */
export function breakView(save: FbSave, players: FbPlayer[], h: Health, today: DayKey, noBreaks?: true): BreakView | undefined {
  const g = globeOf(save);
  const due = breakDue(save.phase, save.season, save.day, g.breaks, worldOf(save), noBreaks);
  if (!due) return undefined;
  const rows = g.duty.filter((d) => d.season === save.season && d.n === due.n);
  const list = rows.length ? rows : callUps(players, g.nations).map(({ player, nation }) => ({ player: player.id, name: player.name, nation, days: [] as DayKey[] }));
  const byId = new Map(players.map((p) => [p.id, p]));
  return {
    n: due.n, day: Math.min(BREAK_DAYS, due.done + 1),
    rows: list.map((r) => ({ player: r.player, name: r.name, nation: r.nation, days: r.days, today: Boolean(byId.get(r.player) && loggedOn(h, byId.get(r.player)!, today)) })),
  };
}

export interface Morning {
  /** Youngsters who grew on the last day played (the reveal), with how much. */
  grew: { name: string; n: number }[];
  /** Trialists waiting to be tied to a habit. */
  trials: FbSquadRow[];
  /** A trial day whose reveal hasn't been seen. */
  newTrials?: DayKey;
  scout?: ScoutLine;
  video?: VideoReport;
  /** Loans at the club today whose arrival hasn't been seen. */
  arrivals: LoanStay[];
  /** Icon loans that have gone home and whose farewell hasn't been seen. */
  farewells: LoanStay[];
  intl?: BreakView;
}
/** The morning (spec §13): who grew overnight, who came to the trials, the scout line, loans arriving, the break. */
export function morningFor(save: FbSave, squad: FbSquadRow[], players: FbPlayer[], bundles: FbBundle[], h: Health, date: DayKey, fixture?: Fixture, past: StoredMatch[] = [], noBreaks?: true): Morning {
  const g = globeOf(save), u = globeUserOf(save);
  const last = save.lastPlayed;
  const grew = squad.filter((y) => y.status === 'growing' && y.lastGrow && y.lastGrow.on === last).map((y) => ({ name: y.name, n: y.lastGrow!.n }));
  const trials = squad.filter((y) => y.status === 'trial');
  const lastTrial = g.trials[g.trials.length - 1];
  const rules = globeRules(save, bundles);
  const club = fixture?.opp ? clubById(fixture.opp) : undefined;
  const opp = club && opponentFor(club);
  const videoOn = on2b(save, date);
  const video = videoOn && opp ? videoFor(save, bundles, opp, club.name, date, fixture?.comp === 'continental', past) : undefined;
  const scout = !videoOn && opp ? scoutFor(save, bundles, opp, club.name, date) : undefined;
  // The lines were written for the night before; on the day itself they say today.
  const today = (line: string) => line.replace(/\bTomorrow\b/g, 'Today').replace(/\btomorrow\b/g, 'today');
  return {
    grew, trials,
    ...(scout ? { scout: { ...scout, line: today(scout.line), weak: scout.weak && { ...scout.weak, line: today(scout.weak.line) } } } : {}),
    ...(video ? { video: { ...video, lines: video.lines.map(today) } } : {}),
    ...(lastTrial && lastTrial.came.length && (!u.seenTrials || u.seenTrials < lastTrial.on) && trials.length ? { newTrials: lastTrial.on } : {}),
    arrivals: loansOn(save, date, rules.loan).filter((s) => !u.seenLoans.includes(s.key)),
    farewells: farewellsFor(g.loans, u, date),
    intl: breakView(save, players, h, date, noBreaks),
  };
}

export interface WorldView {
  save: FbSave;
  noBreaks?: true;
  g: GlobeEngine;
  rules: GlobeRules;
  today: DayKey;
  here: (LoanStay & { left: number })[];
  waiting: { key: string; loan: string; on: DayKey }[];
  past: LoanStay[];
  /** Icon loans that have gone home and whose farewell scene hasn't been seen. */
  farewells: LoanStay[];
  trials: FbSquadRow[];
  academy: FbSquadRow[];
  academyUsed: number;
  week: SleepWeek;
  h: Health;
  players: FbPlayer[];
  squad: FbSquadRow[];
  intl?: BreakView;
}
export async function loadWorld(now = Date.now()): Promise<WorldView | null> {
  const save = await db.fbSave.get('save');
  if (!save) return null;
  rememberClubs(await db.fbClubs.toArray());
  const [bundles, squad, players, h, season] = await Promise.all([db.fbBundles.toArray(), db.fbSquad.toArray(), db.fbPlayers.toArray(), loadHealth(), db.fbSeasons.get(save.season)]);
  const today = dayOfLogging(now);
  const g = globeOf(save);
  const rules = globeRules(save, bundles, today);
  const here = loansOn(save, today, rules.loan).map((s) => ({ ...s, left: daysLeft(s, today) }));
  const filled = save.switch2a && today >= save.switch2a.on ? placesOf(new Map(players.map((p) => [p.id, p])), squad, today, loanOutIds(save, today)).filled : undefined;
  return {
    save, noBreaks: season?.noBreaks, g, rules, today, here, h, players, squad,
    waiting: loansWaiting([...g.loans, ...here], userOf(save).opened),
    past: g.loans.filter((s) => s.until < today).reverse(),
    farewells: farewellsFor(g.loans, globeUserOf(save), today),
    trials: squad.filter((y) => y.status === 'trial'),
    academy: academyList(squad, filled),
    academyUsed: squad.filter((y) => y.status === 'growing' && y.link).length,
    week: sleepWeek(h, today, save.bedtime ?? undefined),
    intl: breakView(save, players, h, today, season?.noBreaks),
  };
}
export const useWorld = () => useLiveQuery(() => loadWorld(), []);
export { loanById };
