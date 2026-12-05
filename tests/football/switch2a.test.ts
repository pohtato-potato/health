import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { TILE } from '../../src/football/parcel';
import { placesOf } from '../../src/football/players/places';
import { returnNews } from '../../src/football/players/departures';
import { loadParcel } from '../../src/football/store/around';
import { loadHealth } from '../../src/football/store/gather';
import { loadTonight } from '../../src/football/store/hooks';
import { finishPaused, playDue } from '../../src/football/store/play';
import { membersOf, rebuildPlayers } from '../../src/football/store/players';
import { foundClub } from '../../src/football/store/save';
import { AXES } from '../../src/football/types';
import { fixture2a } from './fixture2a';

async function restoreFixture(name: string) {
  const { date, h, youth } = fixture2a();
  setDatabase(new HealthDB(name));
  await db.settings.put(h.settings);
  await db.days.bulkPut([...h.days.values()]);
  await db.sessions.bulkPut(h.sessions);
  await db.sets.bulkPut(h.sets);
  await db.entries.bulkPut((['breakfast', 'lunch', 'dinner'] as const).map((meal) => ({
    id: meal, date, meal, at: atOn(date, 720), kind: 'quick', name: 'Test meal', portion: '1', kcal: 600, protein: 40,
  })));
  await db.measurements.put({ id: 'waist', date, at: atOn(date, 720), waistStanding: 80 });
  await db.walk.put({ id: 'walk', kind: 'journal', date, km: 5 });
  await foundClub(addDays(date, -1), { shirt: 'H1', crest: 'a', captain: 'Power' });
  await db.fbSquad.clear();
  await db.fbSquad.bulkPut(youth);
  return { date, youth };
}

const PICKS_NOTICE = 'The team sheet lost 2 picks to the new squad of 24; the highest ratings fill in.';

it('switches once, cleans up squad references, and preserves historic matches and replayed statuses', async () => {
  const { date, youth } = await restoreFixture('fb-switch-legacy');
  const before = addDays(date, -1);
  const morning = addDays(date, 1);
  // Play a legacy night using the pre-switch rules, then restore the unstamped save.
  await db.fbSave.update('save', { switch2a: { on: date } });
  await playDue(atOn(date, 240));
  await finishPaused({ how: 'skipped' });
  const history = await db.fbMatches.toArray();
  expect(history.length).toBeGreaterThan(0);
  const good = 'habit:stretch';
  const left = 'ex:lift-23';
  await db.fbSave.update('save', {
    switch2a: undefined,
    sheet: { picks: { Power: [left, 'missing'], Routine: [good] }, captains: { Power: left, Routine: good }, setPiece: left },
    chem: { Routine: { level: 2, days: 3, xi: [good, 'missing'] } },
  });
  await db.fbSquad.put({ ...youth[0], link: { kind: 'exercise', id: 'lift-23' } });

  await playDue(atOn(morning, 240));

  const save = (await db.fbSave.get('save'))!;
  const squad = await db.fbSquad.toArray();
  const players = await db.fbPlayers.toArray();
  const roster = new Map(players.map((p) => [p.id, p]));
  const members = membersOf(roster, placesOf(roster, squad, date).filled);
  expect(save.switch2a).toEqual({ on: date });
  expect(players.filter((p) => p.status === 'left')).toHaveLength(11);
  expect(AXES.map((axis) => members.filter((p) => p.unit === axis).length)).toEqual([4, 4, 4, 4, 4, 4]);
  expect(save.captain).toBe('Power');
  expect(save.sheet?.picks?.Power ?? []).toEqual([]);
  expect(save.sheet?.picks?.Routine).toEqual([good]);
  expect(save.sheet?.captains).toEqual({ Routine: good });
  expect(save.sheet?.setPiece).toBeUndefined();
  expect(save.chem?.Routine?.xi).toContain(good);
  const memberIds = new Set(members.map((p) => p.id));
  expect(Object.values(save.chem ?? {}).every((unit) => unit.xi.every((id) => memberIds.has(id)))).toBe(true);
  expect(squad.find((y) => y.id === youth[0].id)?.link).toBeUndefined();
  expect((await db.fbNews.toArray()).filter((n) => n.text === PICKS_NOTICE)).toHaveLength(1);

  const matches = await db.fbMatches.toArray();
  const oldMatches = matches.filter((m) => m.date < date);
  expect(oldMatches).toStrictEqual(history);
  expect(JSON.stringify(oldMatches)).toBe(JSON.stringify(history));
  const h = await loadHealth();
  const legacy = rebuildPlayers(h, save, squad, matches, before, () => 'Rivals');
  expect(legacy.players.filter((p) => p.unit === 'Power' && p.status === 'squad')).toHaveLength(33);
  expect(legacy.players.some((p) => p.status === 'reserve' || p.status === 'left')).toBe(false);
  const replay = rebuildPlayers(h, save, squad, matches, date, () => 'Rivals');
  const statuses = (rows: typeof players) => Object.fromEntries(rows.map((p) => [p.id, p.status]));
  expect(statuses(replay.players)).toEqual(statuses(players));
  expect(replay.matches.filter((m) => m.date < date)).toStrictEqual(history);

  const parcel = await loadParcel((await loadTonight(morning))!);
  const names = Array.from({ length: 11 }, (_, i) => `Lift ${i + 23}`).join(', ');
  expect(parcel.tiles.filter((k) => k === 'squad')).toEqual(['squad']);
  expect(TILE).toHaveProperty('squad.title', 'Comings and goings');
  expect(parcel).toHaveProperty('squad', [expect.objectContaining({ text: `11 players left the club: ${names}.` })]);

  await playDue(atOn(addDays(morning, 1), 240));
  expect((await db.fbSave.get('save'))?.switch2a).toEqual({ on: date });
  expect((await db.fbNews.toArray()).filter((n) => n.text === PICKS_NOTICE)).toHaveLength(1);
});

it('groups returns and four-place swaps in the same morning item and skips the notice for zero lost picks', async () => {
  const { date } = await restoreFixture('fb-switch-parcel');
  const { roster } = fixture2a(date);
  const ranked = placesOf(roster, [], date).roster;
  ranked.set('ex:lift-5', { ...ranked.get('ex:lift-5')!, overall: 99 });
  const swap = placesOf(ranked, [], date).news[0];
  const returned = returnNews(ranked.get('ex:lift-33')!, date);
  await playDue(atOn(date, 240));
  expect((await db.fbNews.toArray()).some((n) => n.text.startsWith('The team sheet lost'))).toBe(false);
  await db.fbNews.bulkPut([swap, returned, { ...returned, id: 'older-return', date: addDays(date, -1) }]);

  const parcel = await loadParcel((await loadTonight(addDays(date, 1)))!);
  expect(parcel.tiles.filter((k) => k === 'squad')).toEqual(['squad']);
  expect(parcel).toHaveProperty('squad', expect.arrayContaining([
    expect.objectContaining({ text: 'Lift 05 moves into the four ahead of Lift 04.', parcel: 'squad' }),
    returned,
  ]));
  expect(parcel).toHaveProperty('squad.length', 2);
});
