import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { exportData, restoreData } from '../../src/db/backup';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { foundingRecord } from '../../src/football/pyramid/redraw';
import { finishPaused, playBeforeRedraw, playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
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
  await foundClub(founded, { shirt: 'A1', crest: 'a', captain: 'Pace' });
  await playBeforeRedraw(noon(addDays(founded, 1)));
  await finishPaused({ how: 'assistant' });
  await playBeforeRedraw(noon(addDays(founded, 2)));
  const waiting = waitingOf(await db.fbSave.get('save'));
  expect(waiting).toHaveLength(1);
  const tree = { ...emptyEngine(), earned: 12 };
  const treeUser = { ...emptyUser(), researched: [{ id: 's-kitsponsor', on: founded, cost: 20 }] };
  await db.fbSave.update('save', { world, budget: 1.25, tree, treeUser, paused: waiting[0], scouted: ['ars'] });
  if (world === 1) {
    await db.fbSave.update('save', { engine: undefined, endedMigrated: undefined, waiting: undefined });
    await db.fbMatches.toCollection().modify((match) => { delete match.ended; });
  }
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

  expect(await playDue(noon(on))).toHaveLength(0);
  const after = (await db.fbSave.get('save'))!;
  expect(after).toMatchObject({ world: 2, lastPlayed: on, budget: before.budget, fog: { since: on, old: [] }, scouted: [] });
  expect(after.tree).toEqual(before.tree);
  expect(after.treeUser).toEqual(before.treeUser);
  expect(after.waiting).toBeUndefined();
  expect(after.paused).toBeUndefined();
  expect(await db.fbMatches.toArray()).toEqual(matches);
  expect(await db.fbSquad.toArray()).toEqual(squad);
  expect(await db.fbPlayers.toArray()).toEqual(players);
  expect(await db.fbBundles.toArray()).toEqual(bundles);
  expect(after.redrawn?.founding).toEqual(foundingRecord(matches));
  expect((await db.fbSeasons.get(before.season))?.final).toBeDefined();
  expect(await db.fbSeasons.get(after.season)).toMatchObject({ world: 2, start: addDays(on, 1), noBreaks: true });
  expect((await db.fbClubs.get(OWN))?.tier).toBe(after.redrawn?.division);
  const clubs = await db.fbClubs.toArray();
  expect(clubs.filter((club) => !club.pool && !club.folded)).toHaveLength(96);
  expect(clubs.some((club) => club.old?.name === 'AFC October 2026')).toBe(true);

  const converted = (await exportData()).tables;
  expect(await toWorld2(addDays(on, 1))).toBe(false);
  expect(await playDue(noon(on))).toEqual([]);
  expect((await exportData()).tables).toEqual(converted);

  await playDue(noon(addDays(on, 2)));
  expect(waitingOf(await db.fbSave.get('save')).map((match) => match.date)).toContain(addDays(on, 1));
  expect(await db.fbMatches.where('season').equals(before.season).toArray()).toEqual(matches);
});
