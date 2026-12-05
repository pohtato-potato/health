import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { PARCEL_MAX, TILE_ORDER, parcelTiles } from '../../src/football/parcel';
import * as around from '../../src/football/store/around';
import { loadTonight } from '../../src/football/store/hooks';
import { kickOff, saveWorld } from '../../src/football/store/play';
import { fixtureFor } from '../../src/football/store/tonight';
import { buildFront } from '../../src/football/world/desk';
import { story } from '../../src/football/world/stories';
import { ParcelView } from '../../src/screens/football/Parcel';
import { WdHomeView } from '../../src/screens/football/world/WdHome';
import { TabBar } from '../../src/ui/TabBar';
import { worldWithPeople } from './fixture3a';

const date = '2030-03-10';
const result = (home: string, away: string, weight = 70, spoils: string | null = null, day = date) => story(day,
  { kind: 'result', matchId: 'round-14', home, away, score: [4, 2], upset: false },
  { weight, spoils, subjects: { clubs: [home, away], people: [], habits: [] } });
const signed = () => story(date, { kind: 'signed', personId: 'vale', habitId: '', fee: 1000 },
  { weight: 70, subjects: { clubs: ['bra'], people: ['vale'], habits: [] } });

it('quiet day', async () => {
  const w = await worldWithPeople(date);
  buildFront(w, date);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  expect(html(<WdHomeView front={null} />)).toContain('A quiet day around the world.');
  expect((await around.loadParcel((await loadTonight(date))!)).tiles).not.toContain('world');
  expect(await around.loadWorldDot(date)).toBe(false);
});

it('prints the front-page headline and the top Brabo story in a tile immediately after the result', async () => {
  const w = await worldWithPeople(date);
  const [home, away] = [...w.clubs.keys()].filter((id) => id !== 'bra');
  const match = result(home, away, 110);
  const move = signed();
  w.stories.push(match, move);
  buildFront(w, date);
  expect(w.save.worldDesk!.front.ids[0]).toBe(match.id);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  const tomorrow = addDays(date, 1);
  const t = (await loadTonight(tomorrow))!;
  const parcel = await around.loadParcel(t);
  expect(parcel.tiles).toContain('world');
  expect(parcel.world?.headline).toBe(w.save.worldDesk!.front.lines![match.id]);
  expect(parcel.world?.related).toBe(w.save.worldDesk!.front.lines![move.id]);
  expect(html(<ParcelView t={t} p={parcel} />)).toContain('Around the world');
  expect(PARCEL_MAX).toBe(6);
  expect(parcelTiles(Object.fromEntries(TILE_ORDER.map((kind) => [kind, true])))).toHaveLength(6);
  expect(TILE_ORDER[TILE_ORDER.indexOf('result') + 1]).toBe('world');
});

it('shows the Football tab dot once and clears it for the date the front page was opened', async () => {
  const w = await worldWithPeople(date);
  w.stories.push(signed());
  buildFront(w, date);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  expect(around.worldDot(w.save, w.stories, date)).toBe(true);
  expect(await around.loadWorldDot(date)).toBe(true);
  const spy = vi.spyOn(around, 'useWorldDot').mockReturnValue(true);
  try {
    expect(html(<TabBar active="today" />)).toContain('Football, new World news');
  } finally {
    spy.mockRestore();
  }
  await around.openWorld(date);
  expect((await db.fbSave.get('save'))?.worldDesk?.dotSeen).toBe(date);
  expect(await around.loadWorldDot(date)).toBe(false);
  expect(around.worldDot(w.save, w.stories, addDays(date, 1))).toBe(false);
});

it('only badges qualifying stories about Brabo, former players or the next opponent', async () => {
  const w = await worldWithPeople(date);
  const next = fixtureFor(w.save, w.season)!.opp;
  const peer = Object.keys(w.season.tierOf).find((id) => id !== 'bra' && id !== next && w.season.tierOf[id] === w.season.tierOf.bra)!;
  const unrelated = Object.keys(w.season.tierOf).find((id) => w.season.tierOf[id] !== w.season.tierOf.bra)!;
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  await db.fbStories.bulkPut([result(peer, unrelated, 100), result(next, unrelated, 69)]);
  expect(await around.loadWorldDot(date)).toBe(false);
  await db.fbStories.put(result(next, unrelated, 70));
  expect(await around.loadWorldDot(date)).toBe(true);
  await db.fbStories.clear();
  const former = { ...[...w.people.values()].find((p) => p.kind === 'player')!, id: 'vale', name: 'Vale Finch', habitId: 'stride' };
  await db.fbPeople.put(former);
  await db.fbStories.put(story(date, { kind: 'goals', personId: former.id, clubId: former.clubId!, matchId: 'round-12', count: 3 },
    { weight: 70, subjects: { clubs: [former.clubId!], people: [former.id], habits: [] } }));
  expect(await around.loadWorldDot(date)).toBe(true);
});

it('a spoiling story can neither create a dot nor supply a tile', async () => {
  const w = await worldWithPeople(date);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  await kickOff(date);
  const save = (await db.fbSave.get('save'))!;
  const waiting = save.waiting!.find((m) => m.prep.comp === 'league')!;
  const s = result('bra', waiting.prep.oppId, 100, waiting.id);
  await db.fbStories.where('date').equals(date).delete();
  await db.fbStories.put(s);
  await db.fbSave.update('save', { worldDesk: { front: { date, ids: [s.id], lines: { [s.id]: 'Secret score' } }, used: [], roundups: [] } });
  expect(around.worldDot(save, [s], date)).toBe(false);
  expect(await around.loadWorldDot(date)).toBe(false);
  expect((await around.loadParcel((await loadTonight(addDays(date, 1)))!)).tiles).not.toContain('world');
});
