import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { exportData, restoreData } from '../../src/db/backup';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { POOL } from '../../src/football/pyramid/shape';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { clubById, isRetired, RIVAL_2 } from '../../src/football/data/load';
import { foundingRecord } from '../../src/football/pyramid/redraw';
import { finishPaused, playDue, tonightInput } from '../../src/football/store/play';
import type { FbSave, PausedMatch, StoredMatch } from '../../src/football/store/tables';
import { allAxes } from '../../src/football/types';
import { OWN } from '../../src/football/store/season';
import { toWorld2 } from '../../src/football/store/toWorld2';
import { waitingOf } from '../../src/football/store/waiting';
import { emptyEngine, emptyUser } from '../../src/football/tree/types';

const founded = '2026-11-02';
const on = addDays(founded, 5);
const noon = (day: string) => new Date(`${day}T12:00:00`).getTime();

it.each([undefined, 1] as const)('opens a restored World 1 save (%s) where it stands', async (world) => {
  setDatabase(new HealthDB(`to-world2-source-${world}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  for (let i = -24; i <= 1; i++) {
    const date = addDays(founded, i);
    await patchDay(date, { steps: 8000, foodDone: true, sleep: { asleep: 1380, woke: 420 } });
    await db.entries.put({ id: `meal:${date}`, date, meal: 'lunch', at: noon(date), kind: 'quick', name: 'Meal', portion: '1', kcal: 2200, protein: 140 });
    if (i % 2 === 0) await db.sessions.put({ id: `session:${date}`, date, session: 'A', planName: 'Plan', startedAt: noon(date), endedAt: noon(date) + 3_600_000, status: 'done', short: false, exercises: [] });
  }
  const values = allAxes(10);
  const flags = {};
  const waitingDay = addDays(founded, 1);
  const waiting: PausedMatch = {
    id: waitingDay + ':1', date: waitingDay, season: 1, style: 'grit', scouted: false, picks: [],
    input: { seed: 2, home: true, values, stack: 0, abilities: [], bench: [], pre: [], conds: [],
      opp: { id: 'zur', rating: 40, reach: 0.6, abilities: [], shrinks: {}, presses: {} } },
    prep: { day: 2, matchday: 2, comp: 'league', home: OWN, away: 'zur', oppId: 'zur', braboHome: true,
      values, flags, xi: [], tactic: { pick: 'hold', by: 'assistant' }, rotation: false, sick: false, auto: false,
      derby: false, rival: false, oldSelf: false, vsHigher: false, braboTier: 6 },
  };
  const save: FbSave = {
    id: 'save', world, engine: world === 1 ? undefined : 2, founded, season: 1, phase: 'season', day: 3,
    eventState: { used: [], clubWorldDue: false }, lastPlayed: waitingDay,
    captain: 'Pace', captains: ['Pace'], slots: ['armband', 'second-wind', 'stack'], earned: [],
    budget: 1.25, crest: { step: 1, opt: 'a' }, shirt: 'A1', buzz: true,
    rivals: [{ clubId: 'ant', how: 'legend', since: founded }, { clubId: 'ars', how: 'cup', since: founded }],
    met: ['ars', 'zur'], scouted: ['ars'], physioRoom: false, awakenings: {}, firstRunDone: true,
    tree: { ...emptyEngine(), earned: 12 },
    treeUser: { ...emptyUser(), researched: [{ id: 's-kitsponsor', on: founded, cost: 20 }] },
    paused: waiting, ...(world === undefined ? { waiting: [waiting] } : { seasonOver: waitingDay }),
  };
  const stored: StoredMatch = {
    id: founded + ':1', date: founded, season: 1, day: 1, comp: 'league', home: OWN, away: 'ant', opp: 'ant', braboHome: true,
    values, flags, events: { seed: 1, chances: [], score: [1, 0], xg: [1, 0], moments: [] }, score: [1, 0], result: 'W',
    watched: false, rotation: false, auto: true, ...(world === undefined ? { ended: 'assistant' } : {}),
  };
  await db.fbSave.put(save);
  await db.fbMatches.put(stored);
  await db.fbClubs.put({ id: OWN, tier: 6, rating: 40, style: 'grit' });
  await db.fbSeasons.put({
    id: 1, start: founded, fixtures: { 1: [], 2: [], 3: [], 4: [], 5: [],
      6: [[[OWN, 'ant']], [[OWN, 'zur']], [['ant', OWN]], [['zur', OWN]], [[OWN, 'ars']]] },
    results: { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [{ home: OWN, away: 'ant', score: [1, 0] }] },
    tierOf: { [OWN]: 6, ant: 6, zur: 6, ars: 6 }, deductions: {},
    bigcup: { id: 'bigcup', name: 'The Big Cup', size: 128, rounds: [] }, tiercups: {}, playoffs: {}, dates: { 1: founded, 2: waitingDay },
  });
  await db.fbSquad.put({ id: 'y1', kind: 'youth', name: 'Youth', axis: 'Pace', potential: 3, what: 'Steps', exercise: false, season: 1, logged: [], status: 'growing' });
  await db.fbPlayers.put({ id: 'steps', unit: 'Pace', kind: 'steps', name: 'Steps', art: '', signed: founded, status: 'squad',
    overall: 50, best: 50, bestOn: founded, on: founded, card: { tier: 'bronze', step: 1 },
    versions: [], moments: [], apps: 1, goals: 0, saves: 0, seasons: [1], limitBreaks: [] });
  await db.cupRuns.put({ id: 'current', kind: 'run' } as never);
  expect(waitingOf(await db.fbSave.get('save'))).toHaveLength(1);
  await db.fbBundles.put({ id: 'shop-1', progress: {}, done: founded });
  const backup = JSON.parse(JSON.stringify(await exportData()));
  setDatabase(new HealthDB(`to-world2-restored-${world}`));
  await db.open();
  await restoreData(backup);

  const before = (await db.fbSave.get('save'))!;
  const matches = await db.fbMatches.toArray();
  const squad = await db.fbSquad.toArray();
  const players = await db.fbPlayers.toArray();
  const bundles = await db.fbBundles.toArray();
  expect(before.lastPlayed).toBe(addDays(on, -4));
  expect(matches.length).toBeGreaterThan(0);
  expect(squad.length).toBeGreaterThan(0);
  expect(players.length).toBeGreaterThan(0);

  expect(await tonightInput(on)).toBeUndefined();
  expect(await finishPaused({ how: 'assistant' })).toBeUndefined();
  expect(await playDue(noon(on))).toHaveLength(0);
  const after = (await db.fbSave.get('save'))!;
  expect(after).toMatchObject({ world: 2, lastPlayed: on, budget: before.budget, fog: { since: on, old: [] }, scouted: [] });
  expect(after.rivals[0]).toMatchObject({ clubId: RIVAL_2, how: 'legend' });
  expect(after.rivals.some((r) => r.clubId === 'ars' && r.how === 'cup')).toBe(true);
  expect(after.met).toContain('ars');
  expect(after.met.some(isRetired)).toBe(false);
  expect(await db.cupRuns.get('current')).toBeUndefined();
  expect(clubById(stored.opp).name).toBe('Antigoon FC');
  expect(after.captain).toBe(before.captain);
  expect(after.crest).toEqual(before.crest);
  expect(after.shirt).toBe(before.shirt);
  expect(after.slots).toEqual(before.slots);
  expect(after.tree).toEqual(before.tree);
  expect(after.treeUser).toEqual(before.treeUser);
  expect(after.waiting).toBeUndefined();
  expect(after.paused).toBeUndefined();
  expect(after.seasonOver).toBeUndefined();
  expect(await db.fbMatches.toArray()).toEqual(matches);
  expect(await db.fbSquad.toArray()).toEqual(squad);
  expect(await db.fbPlayers.toArray()).toEqual(players);
  expect(await db.fbBundles.toArray()).toEqual(bundles);
  expect(after.redrawn?.founding).toEqual(foundingRecord(matches));
  expect((await db.fbSeasons.get(before.season))?.final).toMatchObject({ up: {}, down: {} });
  expect(await db.fbSeasons.get(after.season)).toMatchObject({ world: 2, start: addDays(on, 1), noBreaks: true });
  expect((await db.fbClubs.get(OWN))?.tier).toBe(after.redrawn?.division);
  const clubs = await db.fbClubs.toArray();
  expect(clubs.filter((club) => !club.pool && !club.folded)).toHaveLength(96);
  for (let division = 1; division <= 8; division++) expect(clubs.filter((club) => club.tier === division && !club.pool && !club.folded)).toHaveLength(12);
  expect(clubs.some((club) => club.id === 'kbs')).toBe(false);
  expect(clubs.filter((club) => club.pool).every((club) => club.tier === POOL)).toBe(true);
  expect(clubs.filter((club) => !club.folded && club.id !== OWN && !club.old).every((club) => WORLD_CLUBS.some((real) => real.id === club.id))).toBe(true);
  expect(after.redrawn?.vs).toHaveLength(11);
  expect(clubs.some((club) => club.old?.name === 'AFC October 2026')).toBe(true);
  expect(clubs.filter((club) => club.old).every((club) => club.old?.standIn === false)).toBe(true);

  const converted = (await exportData()).tables;
  expect(await toWorld2(addDays(on, 1))).toBe(false);
  expect(await playDue(noon(on))).toEqual([]);
  expect((await exportData()).tables).toEqual(converted);

  await playDue(noon(addDays(on, 2)));
  expect(waitingOf(await db.fbSave.get('save')).map((match) => match.date)).toContain(addDays(on, 1));
  expect(await db.fbMatches.where('season').equals(before.season).toArray()).toEqual(matches);
});
