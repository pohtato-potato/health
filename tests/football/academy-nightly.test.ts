import { expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { jobById } from '../../src/football/desk/jobs';
import { ctxFor } from '../../src/football/players/attributes';
import { youthDay } from '../../src/football/players/youth';
import { globeDay, type GlobeWorld } from '../../src/football/store/globe';
import { rebuildPlayers } from '../../src/football/store/players';
import { newSeason2 } from '../../src/football/store/season';
import type { FbSave, FbSquadRow } from '../../src/football/store/tables';
import { fixture2a } from './fixture2a';

function academyFixture() {
  const { date, h, roster, youth: [y] } = fixture2a();
  const bedtime = 23 * 60;
  const youngster: FbSquadRow = { ...y, link: { kind: 'habit', id: 'stretch' } };
  const save = { phase: 'event', season: 1, bedtime, awakenings: {}, switch2a: { on: date } } as FbSave;
  const world: GlobeWorld = { h, save, season: newSeason2(1, date, []), squad: [youngster], roster, ctx: ctxFor(h, bedtime), bundles: new Map(), news: [] };
  return { date, h, bedtime, youngster, world };
}

it.each([
  { kept: false, bedtimeGrowth: 0, nightlyGrowth: 10 },
  { kept: true, bedtimeGrowth: 25, nightlyGrowth: 20 },
])('adds $nightlyGrowth over ten nights with kept bedtime set to $kept', ({ kept, bedtimeGrowth, nightlyGrowth }) => {
  const { date, h, bedtime, youngster, world } = academyFixture();
  let legacy = youngster;
  for (let i = 0; i < 10; i++) {
    const day = addDays(date, i);
    h.days.set(day, { date: day, sleep: { asleep: kept ? bedtime : 120, woke: 420, rested: 4 } });
    legacy = youthDay(h, legacy, day, bedtime);
    globeDay(world, day, 1);
  }
  expect(legacy.growth).toBe(3 + bedtimeGrowth);
  expect(world.squad[0].growth).toBe(3 + bedtimeGrowth + nightlyGrowth);
});

it('starts on the switch date and rebuilds the same growth without doubling a recorded night', () => {
  const { date, h, youngster, world } = academyFixture();
  h.days.set(date, { date });
  const before = addDays(date, -1);
  globeDay(world, before, 1);
  expect(world.squad[0].growth).toBe(3);
  globeDay(world, date, 1);
  const [folded] = world.squad;
  expect(folded).toMatchObject({ growth: 4, grown: [date], lastGrow: { on: date, n: 1 } });
  expect(rebuildPlayers(h, world.save, [youngster], [], date, () => '').squad).toEqual([folded]);
  expect(rebuildPlayers(h, world.save, [folded], [], date, () => '').squad).toEqual([folded]);
});

it('waits for twelve linked sessions and twelve growth to promote', () => {
  const { date, h, youngster } = academyFixture();
  let y: FbSquadRow = { ...youngster, growth: 0 };
  for (let i = 0; i < 12; i++) {
    const day = addDays(date, i);
    h.days.set(day, { date: day, ticks: i < 11 ? { 'stretch:0': 1 } : {} });
    y = youthDay(h, y, day, undefined, { nightly: true, sessions: 10 });
  }
  expect(y).toMatchObject({ growth: 12, status: 'growing' });
  expect(y.sessions).toHaveLength(11);
  const next = addDays(date, 12);
  h.days.set(next, { date: next, ticks: { 'stretch:0': 1 } });
  expect(youthDay(h, y, next, undefined, { nightly: true })).toMatchObject({ status: 'promoted' });
  expect(youthDay(h, { ...y, growth: 10 }, next, undefined, { nightly: true })).toMatchObject({ growth: 11, status: 'growing' });
});

it('grows an unlinked youngster without counting sessions', () => {
  const { date, h, bedtime, youngster } = academyFixture();
  const y = { ...youngster, link: undefined };
  expect(youthDay(h, y, date, bedtime, { nightly: true })).toMatchObject({ growth: 5, sessions: [], status: 'growing' });
});

it('no longer offers the academy job at the Desk', () => {
  expect(jobById('academy')).toBeUndefined();
});
