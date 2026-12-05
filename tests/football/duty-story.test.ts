import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { traitById } from '../../src/football/content/traits';
import { registerClubs } from '../../src/football/data/load';
import * as duty from '../../src/football/globe/duty';
import { goodWeek } from '../../src/football/habitDay';
import { seedWorld2 } from '../../src/football/pyramid/world';
import { pickTrait } from '../../src/football/rotation/traits';
import { loadHealth } from '../../src/football/store/gather';
import { dutyStory } from '../../src/football/store/globe';
import { loadWorld } from '../../src/football/store/globeActions';
import { loadTonight } from '../../src/football/store/hooks';
import { playDue } from '../../src/football/store/play';
import { playerCtx } from '../../src/football/store/players';
import { foundClub } from '../../src/football/store/save';
import { newSeason2, OWN } from '../../src/football/store/season';
import { waitingOf } from '../../src/football/store/waiting';
import { fixtureDefs, FIXTURE_SEEDS } from './fixtures/pyramidClubs';

const START = '2026-12-01';
const fold = (date: string) => playDue(atOn(addDays(date, 1), 12 * 60));
const storyRows = async () => (await db.fbNews.toArray()).filter((row) => row.id.includes(':duty:'));
let dbNumber = 0;

beforeEach(async () => {
  setDatabase(new HealthDB(`fb-duty-story-${++dbNumber}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  for (let i = -14; i < 12; i++) await patchDay(addDays(START, i), {
    steps: 12000, sleep: { asleep: 23 * 60, woke: 6 * 60 },
  });
  await foundClub(START, { shirt: 'H1', crest: 'a' });
  registerClubs(fixtureDefs());
  const own = (await db.fbClubs.get(OWN))!;
  const clubs = seedWorld2(FIXTURE_SEEDS, own, 5, []);
  await db.fbClubs.clear();
  await db.fbClubs.bulkPut(clubs);
  await db.fbSeasons.put(newSeason2(1, START, clubs));
  await db.fbSave.update('save', { world: 2, rivals: [], switch2b: { on: addDays(START, 10) } });
});

afterEach(() => vi.restoreAllMocks());

it('finishes an open break and shortens the next season from 34 days to 28', async () => {
  await fold(addDays(START, 9));
  const open = (await db.fbSave.get('save'))!;
  expect(open.day).toBe(10);
  expect(open.globe?.breaks).toEqual([{ season: 1, n: 1, days: [addDays(START, 9)] }]);

  const lastOld = addDays(START, 33);
  await fold(addDays(lastOld, 1));
  const old = (await db.fbSeasons.get(1))!;
  expect(old.noBreaks).toBeUndefined();
  expect(old.dates[28]).toBe(lastOld);
  const ended = (await db.fbSave.get('save'))!;
  expect(ended.globe?.breaks.map((b) => b.days.length)).toEqual([3, 3]);
  expect(ended.globe?.duty.some((d) => d.n === 1 && d.days.length >= 2 && d.settled !== 'quiet')).toBe(true);

  await fold(addDays(lastOld, ended.event!.days));
  const next = (await db.fbSeasons.get(2))!;
  expect(next.noBreaks).toBe(true);
  const day10 = addDays(next.start, 9), day20 = addDays(next.start, 19);
  await fold(addDays(day10, -1));
  const logging = vi.spyOn(duty, 'loggedOn');
  expect((await loadWorld(atOn(day10, 12 * 60)))?.intl).toBeUndefined();
  expect((await loadTonight(day10))?.morning.intl).toBeUndefined();
  await fold(day10);
  const waiting = waitingOf(await db.fbSave.get('save'));
  expect(waiting.some((p) => p.date === day10 && p.prep.comp === 'league')).toBe(true);
  expect(await db.fbMatches.where('date').equals(day10).count()).toBe(0);

  await fold(addDays(next.start, 27));
  const short = (await db.fbSeasons.get(2))!;
  expect(Object.values(short.dates)).toEqual(Array.from({ length: 28 }, (_, i) => addDays(next.start, i)));
  const end = (await db.fbSave.get('save'))!;
  expect(end.globe?.breaks).toEqual(ended.globe?.breaks);
  expect(end.globe?.duty).toEqual(ended.globe?.duty);
  const playedLeague = (await db.fbMatches.toArray()).filter((m) => m.season === 2 && m.comp === 'league');
  const waitingLeague = waitingOf(end).filter((p) => p.season === 2 && p.prep.comp === 'league');
  expect(playedLeague.length + waitingLeague.length).toBe(22);
  expect(logging).not.toHaveBeenCalled();
  const stories = (await storyRows()).filter((row) => row.date >= next.start);
  expect([...new Set(stories.map((row) => row.date))]).toEqual([day10, day20]);
  expect(stories.every((row) => /^.+ played for .+\.$/.test(row.text) && !row.text.includes('sharper'))).toBe(true);
}, 120_000);

it('uses the called-up players’ habit axes, reuses the seeded trait draw and grants a fallback +1 once', async () => {
  const date = addDays(START, 9);
  for (let i = 0; i < 7; i++) await patchDay(addDays(date, -i), { sleep: { asleep: 23 * 60, woke: 2 * 60 } });
  const h = await loadHealth();
  expect(goodWeek(h, date, 'Pace')).toBe(true);
  expect(goodWeek(h, date, 'Rest')).toBe(false);
  const save = (await db.fbSave.get('save'))!;
  save.switch2b = { on: START };
  save.day = 10;
  const pace = (await db.fbPlayers.get('pace:steps'))!;
  const weak = (await db.fbPlayers.get('rest:hours'))!;
  const full = {
    ...pace,
    limitBreaks: ['one', 'two', 'three'].map((trait) => ({ trait, on: START, tier: 'bronze' as const, why: 'habit' })),
  };
  // Both Pace cases use the same real player definition, one per scenario.
  for (const player of [pace, full]) {
    const roster = new Map([[player.id, player], [weak.id, weak]]);
    const season = { ...(await db.fbSeasons.get(1))!, noBreaks: true as const };
    const w = { save: structuredClone(save), season, h, roster, ctx: playerCtx(h, save, []), squad: [], bundles: new Map(), news: [] as Awaited<ReturnType<typeof storyRows>> };
    w.save.globe = { loans: [], met: [], trials: [], breaks: [], duty: [], nations: { [player.id]: 'RO', [weak.id]: 'EN' } };
    dutyStory(w, date);
    dutyStory(w, date);
    const reward = roster.get(player.id)?.duty;
    expect(reward).toHaveLength(1);
    const line = w.news.find((row) => row.id === `${date}:duty:${player.id}`)?.text;
    if (player === pace) {
      const trait = pickTrait(pace, `${date}:duty`, 'duty')!;
      expect(trait).toBeDefined();
      expect(reward?.[0]).toEqual({ on: date, nation: 'RO', trait });
      expect(line).toBe(`${player.name} played for Romania and came back sharper: ${traitById(trait)?.name}.`);
    } else {
      expect(reward?.[0]).toMatchObject({ on: date, nation: 'RO', attr: expect.any(String), d: 1 });
      expect(line).toMatch(/^.+ played for Romania and came back sharper: \+1 .+\.$/);
    }
    expect(roster.get(weak.id)?.duty).toBeUndefined();
    expect(w.news).toHaveLength(2);
    expect(w.news).toContainEqual(expect.objectContaining({ id: `${date}:duty:${weak.id}`, text: `${weak.name} played for England.` }));
  }
});
