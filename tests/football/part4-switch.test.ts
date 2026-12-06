import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { patchDay } from '../../src/db/actions';
import { db, HealthDB, setDatabase, TABLES } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { loadWorld, playDue, saveWorld } from '../../src/football/store/play';
import { foundClub, resetFootball } from '../../src/football/store/save';
import * as twoA from '../../src/football/store/switch2a';
import * as twoB from '../../src/football/store/switch2b';
import * as threeA from '../../src/football/store/switch3a';
import * as four from '../../src/football/store/switch4';
import type { ChatLine } from '../../src/football/story4/types';
import type { Story } from '../../src/football/world/types';
import { playDueDone } from './helpers/matchday';
import { sampleSnapshot, worldWithPeople } from './fixture3a';

const first = '2026-11-06';
const seed3a = threeA.switchTo3a;
let n = 0;

beforeEach(() => setDatabase(new HealthDB(`fb-part4-${++n}`)));
afterEach(() => vi.restoreAllMocks());

it('declares the v20 chat table and includes it in backups', async () => {
  await db.open();
  expect(db.verno).toBe(21);
  const { primKey, indexes } = db.fbChat.schema;
  expect([primKey.name, ...indexes.map((index) => index.name)]).toEqual(['id', 'date', 'season']);
  expect(TABLES).toContain('fbChat');
});

it('keeps existing stories when opening a v19 database at v20', async () => {
  const legacy = new Dexie(db.name);
  legacy.version(19).stores({ fbStories: 'id, date, kind' });
  const story: Story = {
    id: 's1', date: first, kind: 'result', subjects: { clubs: ['c1', 'c2'], people: [], habits: [] },
    weight: 50, facts: { kind: 'result', matchId: 'm1', home: 'c1', away: 'c2', score: [1, 0], upset: false },
    spoils: null,
  };
  try {
    await legacy.table('fbStories').put(story);
  } finally {
    legacy.close();
  }

  await db.open();
  expect(db.verno).toBe(21);
  expect(await db.fbStories.get(story.id)).toEqual(story);
});

it('requires 3a, opens the dressing room once and applies from the switch date', async () => {
  const w = await worldWithPeople(first);
  const activation = w.save.switch3a;
  delete w.save.switch3a;
  w.news.length = 0;

  four.switchTo4(w, first);
  expect(w.save.switch4).toBeUndefined();
  expect(w.save.part4).toBeUndefined();
  expect(w.news).toEqual([]);
  expect(four.on4(w.save, first)).toBe(false);

  w.save.switch3a = activation;
  four.switchTo4(w, first);
  expect(w.save.switch4).toEqual({ on: first });
  expect(w.save.part4).toEqual({ lines: [], honours: [], eras: [], unitWeeks: [], near: [], founded: [], chatted: [] });
  expect(four.on4(w.save, addDays(first, -1))).toBe(false);
  expect(four.on4(w.save, first)).toBe(true);

  const part4 = w.save.part4!;
  part4.chatted.push('m1');
  four.switchTo4(w, addDays(first, 1));
  expect(w.save.switch4).toEqual({ on: first });
  expect(w.save.part4?.chatted).toEqual(['m1']);
  expect(w.news).toEqual([{
    id: `${first}:switch4`, date: first, kind: 'club', text: 'The dressing room opens: the squad has a group chat now.',
  }]);
  expect(w.chat).toEqual([]);
});

it('switch4 after a 5-night gap', async () => {
  for (let i = 0; i < 5; i++) await patchDay(addDays(first, i), { steps: 10000 });
  await foundClub(first, { shirt: 'H1', crest: 'a' });
  const switch2a = vi.spyOn(twoA, 'switchTo2a');
  const switch2b = vi.spyOn(twoB, 'switchTo2b');
  const switch3a = vi.spyOn(threeA, 'switchTo3a').mockImplementation((w, date) => seed3a(w, date, sampleSnapshot()));
  const switch4 = vi.spyOn(four, 'switchTo4');
  const morning = atOn(addDays(first, 5), 240);

  await playDue(atOn(addDays(first, 1), 240) - 1);
  expect((await db.fbSave.get('save'))?.switch4).toBeUndefined();
  await playDue(morning);

  for (const step of [switch2a, switch2b, switch3a, switch4]) {
    expect(step.mock.calls.map(([, date]) => date)).toEqual([first]);
  }
  expect(switch2a.mock.invocationCallOrder[0]).toBeLessThan(switch2b.mock.invocationCallOrder[0]);
  expect(switch2b.mock.invocationCallOrder[0]).toBeLessThan(switch3a.mock.invocationCallOrder[0]);
  expect(switch3a.mock.invocationCallOrder[0]).toBeLessThan(switch4.mock.invocationCallOrder[0]);
  expect(await db.fbSave.get('save')).toMatchObject({
    switch2a: { on: first }, switch2b: { on: first }, switch3a: { on: first }, switch4: { on: first },
    lastPlayed: addDays(first, 4),
  });
  expect(await playDue(morning)).toEqual([]);
  expect(switch4).toHaveBeenCalledTimes(1);
  expect((await db.fbNews.toArray()).filter((row) => row.id.endsWith(':switch4')).map((row) => row.date)).toEqual([first]);
});

it('stored matches unchanged across the switch', async () => {
  await patchDay(first, { steps: 10000 });
  await foundClub(first, { shirt: 'H1', crest: 'a' });
  vi.spyOn(threeA, 'switchTo3a').mockImplementation((w, date) => seed3a(w, date, sampleSnapshot()));
  // Fold one night with 3a active, then release part 4 for the next night.
  const switch4 = vi.spyOn(four, 'switchTo4').mockImplementationOnce(() => {});
  await playDueDone(atOn(addDays(first, 1), 240));
  const stored = (await db.fbMatches.where('date').equals(first).toArray())
    .find((match) => match.home === 'bra' || match.away === 'bra');
  expect(stored).toBeDefined();
  expect((await db.fbSave.get('save'))?.switch4).toBeUndefined();
  switch4.mockRestore();

  const switched = addDays(first, 1);
  await playDue(atOn(addDays(switched, 1), 240));
  expect((await db.fbSave.get('save'))?.switch4).toEqual({ on: switched });
  expect(await db.fbMatches.get(stored!.id)).toEqual(stored);

  const last = addDays(switched, 10);
  await playDue(atOn(addDays(last, 1), 240));
  expect((await db.fbSave.get('save'))?.lastPlayed).toBe(last);
  expect(await db.fbMatches.get(stored!.id)).toEqual(stored);
});

it('saves new chat and loads recent bank line ids through the World round-trip', async () => {
  await foundClub(first, { shirt: 'H1', crest: 'a' });
  const save = (await db.fbSave.get('save'))!;
  const chat: ChatLine = {
    id: `${first}:chat:0`, date: first, season: 1, speaker: { role: 'staff', name: 'Milo Vale' },
    text: 'The ground opens.', lineId: 'ground-opens', spoils: null, thread: `${first}:chat`,
  };
  const recent = { ...chat, id: 'recent', date: addDays(first, -31), lineId: 'recent-line' };
  const older = { ...chat, id: 'older', date: addDays(first, -32), lineId: 'older-line' };
  await db.fbChat.bulkPut([recent, older]);

  const w = await loadWorld(save, first);
  expect(w.chat).toEqual([]);
  expect(w.chatUsed).toEqual([{ id: recent.lineId, date: recent.date }]);
  w.chat.push(chat);
  expect(await saveWorld(w, save, () => true)).toBe(true);

  expect(await db.fbChat.get(chat.id)).toEqual(chat);
  const reloaded = await loadWorld((await db.fbSave.get('save'))!, first);
  expect(reloaded.chat).toEqual([]);
  expect(reloaded.chatUsed).toEqual([{ id: recent.lineId, date: recent.date }, { id: chat.lineId, date: chat.date }]);

  await resetFootball();
  expect(await db.fbChat.count()).toBe(0);
});
