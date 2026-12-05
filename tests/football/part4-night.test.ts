import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { patchDay, patchSettings } from '../../src/db/actions';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { foldNight, loadWorld, playDue, saveWorld } from '../../src/football/store/play';
import { foundClub, markWatched } from '../../src/football/store/save';
import { loadChat, pruneChat } from '../../src/football/store/story4';
import * as threeA from '../../src/football/store/switch3a';
import { waitingOf } from '../../src/football/store/waiting';
import * as habits from '../../src/football/story4/habits';
import type { ChatLine } from '../../src/football/story4/types';
import { emptyEngine, emptyUser } from '../../src/football/tree/types';
import { sampleSnapshot } from './fixture3a';
import { playDueDone } from './helpers/matchday';

const first = '2026-11-06';
const seed3a = threeA.switchTo3a;
let n = 0;

beforeEach(async () => {
  setDatabase(new HealthDB(`fb-part4-night-${++n}`));
  await foundClub(first, { shirt: 'H1', crest: 'a' });
  vi.spyOn(threeA, 'switchTo3a').mockImplementation((w, date) => seed3a(w, date, sampleSnapshot()));
});
afterEach(() => vi.restoreAllMocks());

it('writes a storyline and chat on the fifth day of a six-day streak', async () => {
  // Steps first signs on the second folded night.
  for (let i = 1; i <= 6; i++) await patchDay(addDays(first, i), { steps: 10000 });
  await playDue(atOn(addDays(first, 7), 240));

  const fifth = addDays(first, 5);
  const lines = await db.fbStories.where('kind').equals('storyline').toArray();
  expect(lines.filter((line) => line.subjects.habits.includes('pace:steps'))).toEqual([
    expect.objectContaining({
      date: fifth,
      facts: { kind: 'storyline', habitId: 'pace:steps', line: 'streak', beat: 'open', n: 5 },
    }),
  ]);
  expect(await db.fbChat.where('date').equals(fifth).toArray()).toContainEqual(
    expect.objectContaining({ speaker: expect.objectContaining({ ref: 'pace:steps' }), spoils: null }),
  );
});

it('chat hides an unwatched result', async () => {
  await patchDay(first, { steps: 10000 });
  const [match] = await playDueDone(atOn(addDays(first, 1), 240));
  expect(match.watched).toBe(false);
  const next = addDays(first, 1);
  await playDue(atOn(addDays(next, 1), 240));

  const rows = (await db.fbChat.toArray()).filter((line) => line.spoils === match.id);
  expect(rows.length).toBeGreaterThan(0);
  expect((await loadChat()).filter((line) => line.spoils === match.id)).toEqual([]);
  await markWatched(match.id);
  expect(await loadChat({ since: next })).toEqual(expect.arrayContaining(rows));
  expect(await loadChat({ since: addDays(next, 1) })).toEqual([]);
});

it('writes no chat on a quiet night', async () => {
  const save = (await db.fbSave.get('save'))!;
  const w = await loadWorld(save, first);
  w.save.seasonOver = first; // No fixture runs while the season is settling.
  foldNight(w, first, true);
  expect(w.save.switch4?.on).toBe(first);
  expect(w.matches).toEqual([]);
  expect(waitingOf(w.save)).toEqual([]);
  expect(await saveWorld(w, save, () => true)).toBe(true);
  expect(await db.fbChat.count()).toBe(0);
});

it('catch-up keeps 6 a night', async () => {
  const index = vi.spyOn(habits, 'habitIndex');
  const checklist = ['Balance', 'Stretch', 'Journal', 'Read'].map((name) => ({
    id: name.toLowerCase(), name, slots: ['Morning'], active: true,
  }));
  await patchSettings({ checklist });
  const ticks = Object.fromEntries(checklist.map(({ id }) => [`${id}:0`, 1]));
  for (let i = 0; i < 10; i++) await patchDay(addDays(first, i), { steps: 10000, ticks });
  await playDue(atOn(addDays(first, 10), 240));

  expect((await db.fbSave.get('save'))?.lastPlayed).toBe(addDays(first, 9));
  expect(index).toHaveBeenCalledTimes(1);
  const counts = new Map<string, number>();
  const rows = await db.fbChat.toArray();
  expect(rows.length).toBeGreaterThan(6);
  for (const row of rows) counts.set(row.date, (counts.get(row.date) ?? 0) + 1);
  expect(Math.max(...counts.values())).toBeLessThanOrEqual(6);
  expect(new Set(rows.map((row) => row.lineId)).size).toBe(rows.length);
});

it('keeps the staff report in news and hides its chat until the waiting match is watched', async () => {
  await patchSettings({
    checklist: [{ id: 'med', name: 'Medicine', slots: ['Morning'], active: true, med: { kind: 'medicine' } }],
  });
  await patchDay(first, { ticks: { 'med:0': 1 } });
  await db.fbSave.update('save', {
    tree: { ...emptyEngine(), doctorXp: 13 },
    treeUser: { ...emptyUser(), researched: [{ id: 'p-physioroom', on: first, cost: 1 }] },
  });

  await playDue(atOn(addDays(first, 1), 240));
  const [waiting] = waitingOf(await db.fbSave.get('save'));
  const chat = (await db.fbChat.toArray()).find((line) => line.speaker.ref === 'club-doctor');
  expect(chat).toMatchObject({ date: first, speaker: { role: 'staff', name: 'Club doctor' }, spoils: waiting.id });
  expect(await db.fbMatches.get(waiting.id)).toBeUndefined();
  expect(await loadChat()).not.toContainEqual(chat);

  const [match] = await playDueDone(atOn(addDays(first, 1), 240));
  expect(match.id).toBe(waiting.id);
  const news = await db.fbNews.get(`${first}:staff:club-doctor`);
  expect(news?.text).toBeTruthy();
  expect(chat?.text).toContain(news!.text);
  expect(await loadChat()).not.toContainEqual(chat);
  await markWatched(match.id);
  expect(await loadChat()).toContainEqual(chat);
});

it('pruneChat keeps the current and previous seasons', async () => {
  const rows: ChatLine[] = [1, 2, 3, 4].map((season) => ({
    id: `chat-${season}`, date: addDays(first, season), season,
    speaker: { role: 'habit', name: 'Steps' }, text: 'Good session.',
    lineId: 'session', spoils: null, thread: `thread-${season}`,
  }));
  await db.fbChat.bulkPut(rows);
  await pruneChat(4);
  expect(await loadChat()).toEqual([rows[3], rows[2]]);
});
