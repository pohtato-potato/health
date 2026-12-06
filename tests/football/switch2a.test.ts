import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { armbandOf } from '../../src/football/story4/leaders';
import { emptyDesk } from '../../src/football/desk/types';
import { factsOf } from '../../src/football/fog/fog';
import { TILE } from '../../src/football/parcel';
import { placesOf } from '../../src/football/players/places';
import { returnNews } from '../../src/football/players/departures';
import { loadParcel, openParcel } from '../../src/football/store/around';
import { loadHealth } from '../../src/football/store/gather';
import { morningReports } from '../../src/football/store/fog';
import { loadTonight } from '../../src/football/store/hooks';
import { finishPaused, playDue, tonightInput } from '../../src/football/store/play';
import { membersOf, rebuildPlayers } from '../../src/football/store/players';
import { foundClub } from '../../src/football/store/save';
import { setAssignment } from '../../src/football/store/scouts';
import { fixturesFor } from '../../src/football/store/tonight';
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

it('runs scouts from the switch night and groups their reports in the next parcel', async () => {
  const { date } = await restoreFixture('fb-switch-scouts');
  const before = addDays(date, -1);
  const morning = addDays(date, 1);
  await db.fbSave.update('save', { switch2a: { on: date } });
  await playDue(atOn(date, 240));
  const legacy = (await db.fbSave.get('save'))!;
  expect(legacy.scouts).toBeUndefined();
  expect(legacy.scoutLog).toBeUndefined();
  const season = (await db.fbSeasons.get(legacy.season))!;
  const opp = fixturesFor(legacy, season).find((f) => f.comp === 'league')!.opp;
  const tier = season.tierOf[opp];
  const clubs = Object.keys(season.tierOf).filter((id) => id !== 'bra' && !legacy.met.includes(id)).slice(0, 2);
  const desk = { ...emptyDesk(), dice: { [morning]: [{ axis: 'Pace' as const, score: 13, value: 5 as const, reason: 'Test steps' }] },
    spends: clubs.map((target, i) => ({ id: String(i), day: before, axis: 'Pace' as const, value: 3 as const, job: 'scout' as const, target, effects: [] })) };
  await db.fbSave.update('save', { switch2a: undefined, desk });

  await playDue(atOn(morning, 240));
  const save = (await db.fbSave.get('save'))!;
  expect(save.switch2a).toEqual({ on: date });
  expect(save.scouts?.map((s) => [s.target, s.filled])).toEqual([[clubs[1], 0], [clubs[0], 0], [`div:${tier}`, 2]]);
  expect(save.scoutLog?.map(({ day, e }) => [day, e.kind])).toEqual([[date, 'scout'], [date, 'scout']]);
  expect(factsOf(save, clubs[0], date).has('weak')).toBe(false);
  expect(factsOf(save, clubs[0], morning).has('weak')).toBe(true);
  expect(morningReports(save, date).reports).toEqual([]);
  expect(morningReports(save, morning)).toMatchObject({ reports: [{ club: clubs[1] }, { club: clubs[0] }], leads: [] });
  const parcel = await loadParcel((await loadTonight(morning))!);
  expect(parcel.tiles.filter((kind) => kind === 'scout')).toEqual(['scout']);
  expect(parcel.scouts.reports).toHaveLength(2);

  await setAssignment('s3', clubs[1]);
  expect((await db.fbSave.get('save'))?.scouts?.[2]).toMatchObject({ target: clubs[1], filled: 0 });
  await playDue(atOn(morning, 240));
  expect((await db.fbSave.get('save'))?.scoutLog).toEqual(save.scoutLog);
});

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
  // Part 4 switched on the same morning: the automatic captain took the armband (owner, round 19).
  expect(armbandOf(save, date)).toBe(save.switch4 ? save.part4?.captain?.unit : 'Power');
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
  await openParcel(date);
  await db.fbNews.bulkPut([swap, returned, { ...returned, id: 'older-return', date: addDays(date, -1) }]);

  const parcel = await loadParcel((await loadTonight(addDays(date, 1)))!);
  expect(parcel.tiles.filter((k) => k === 'squad')).toEqual(['squad']);
  expect(parcel).toHaveProperty('squad', expect.arrayContaining([
    expect.objectContaining({ text: 'Lift 05 moves into the four ahead of Lift 04.', parcel: 'squad' }),
    returned,
  ]));
  expect(parcel).toHaveProperty('squad.length', 2);
});

it('C1 keeps a growing youngster tied to a habit across the switch and through promotion', async () => {
  const { date, youth } = await restoreFixture('fb-switch-linked-youth');
  const tomorrow = addDays(date, 1);
  const link = { kind: 'habit', id: 'stretch' } as const;
  const sessions = Array.from({ length: 10 }, (_, i) => addDays(date, i - 11));
  await db.fbSquad.put({ ...youth[2], link, sessions, growth: 10 });
  await db.days.update(date, { ticks: { 'stretch:0': 1 } });
  await db.days.put({ date: tomorrow, ticks: { 'stretch:0': 1 } });
  await playDue(atOn(tomorrow, 240));
  expect(await db.fbPlayers.get('habit:stretch')).toMatchObject({ status: 'academy' });
  expect(await db.fbSquad.get(youth[2].id)).toMatchObject({ status: 'growing', link, sessions: [...sessions, date] });
  await playDue(atOn(addDays(tomorrow, 1), 240));
  const promoted = await db.fbSquad.get(youth[2].id);
  expect(promoted).toMatchObject({ status: 'promoted', link, sessions: [...sessions, date, tomorrow] });
  expect(promoted!.growth).toBeGreaterThanOrEqual(12);
});

it('I1 delivers all squad news from a catch-up in one parcel', async () => {
  const { date } = await restoreFixture('fb-switch-catch-up-news');
  const opening = addDays(date, 3);
  await db.fbSave.update('save', { switch2a: { on: date } });
  await playDue(atOn(date, 240));
  await db.fbSave.update('save', { switch2a: undefined });
  await openParcel(date);
  await playDue(atOn(opening, 240));
  const later = { ...returnNews(fixture2a(date).roster.get('ex:lift-33')!, addDays(date, 2)), id: 'later-return' };
  await db.fbNews.put(later);
  const parcel = await loadParcel((await loadTonight(opening))!);
  const names = Array.from({ length: 11 }, (_, i) => `Lift ${i + 23}`).join(', ');
  expect(parcel.tiles.filter((kind) => kind === 'squad')).toEqual(['squad']);
  expect(parcel.squad).toEqual(expect.arrayContaining([expect.objectContaining({ text: `11 players left the club: ${names}.` }), later]));
  await openParcel(opening);
  expect((await loadParcel((await loadTonight(addDays(opening, 1)))!)).squad).toEqual([]);
});

it.each([false, true])('M2 shows the values the match draws with an academy starter (switch stored: %s)', async (switched) => {
  const { date, youth } = await restoreFixture(`fb-switch-axis-values-${switched}`);
  await db.fbSave.update('save', {
    ...(switched ? { switch2a: { on: addDays(date, -1) } } : {}),
    sheet: { picks: { Rest: [`youth:${youth[0].id}`] } },
  });
  const day = addDays(date, -1);
  await db.days.put({ date: day, seal: { at: atOn(day, 1200), values: { Rest: 15 }, flags: {} } });
  const preview = (await tonightInput(day))!;
  expect(preview.input.fractionalAxes).toBe(true);
  expect((await loadTonight(day))?.liveValues).toEqual(preview.input.values);
});

it("M8 brings on a promoted youngster from the four's bench at 60 minutes", async () => {
  const { date, youth } = await restoreFixture('fb-switch-promoted-bench');
  const day = addDays(date, -1);
  await db.fbSquad.put({ ...youth[2], status: 'promoted', link: { kind: 'habit', id: 'stretch' } });
  await db.days.put({ date: day, ticks: { 'stretch:0': 1 } });
  await db.fbSave.update('save', { sheet: { picks: { Routine: ['habit:journal', 'habit:read'] } } });
  expect((await tonightInput(day))?.input.bench).toContainEqual({ axis: 'Routine', plus: 2 });
});

it('M9 drops stale picks, captains and set-piece takers on later nights', async () => {
  const { date } = await restoreFixture('fb-switch-later-picks');
  await playDue(atOn(date, 240));
  const left = 'ex:lift-23';
  await db.fbSave.update('save', { sheet: { picks: { Power: [left] }, captains: { Power: left }, setPiece: left } });
  await playDue(atOn(addDays(date, 1), 240));
  expect((await db.fbSave.get('save'))?.sheet).toEqual({ picks: { Power: [] }, captains: {} });
  await playDue(atOn(addDays(date, 2), 240));
  expect((await db.fbNews.toArray()).filter((n) => n.text.startsWith('The team sheet lost 1 picks'))).toHaveLength(1);
});

it.each([[4, 1], [18, 2]])('M11 fills the scout clock by the whole day score with a second axis at %s', async (second, segments) => {
  const { date } = await restoreFixture(`fb-switch-strong-day-${second}`);
  const day = addDays(date, -1);
  const save = (await db.fbSave.get('save'))!;
  const season = (await db.fbSeasons.get(save.season))!;
  const target = `div:${season.tierOf.bra}`;
  await db.fbSave.update('save', {
    switch2a: { on: day }, scouts: [{ id: 's1', name: 'Mira Osei', target, filled: 0 }],
    desk: { ...emptyDesk(), dice: { [date]: [
      { axis: 'Pace', score: 18, value: 6, reason: 'Test steps' },
      { axis: 'Fuel', score: second, value: second === 4 ? 2 : 6, reason: 'Test food' },
    ] } },
  });
  await playDue(atOn(date, 240));
  expect((await db.fbSave.get('save'))?.scouts?.[0].filled).toBe(segments);
});
