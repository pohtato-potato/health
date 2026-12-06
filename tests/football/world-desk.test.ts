import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { kickOff, saveWorld } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import { buildFront, buildRoundup, loadWorldDesk, ROUNDUP_GROUPS, roundupGroup } from '../../src/football/world/desk';
import { story } from '../../src/football/world/stories';
import type { StoryFacts } from '../../src/football/world/types';
import { worldWithPeople } from './fixture3a';

const start = '2030-03-10';
const report = (date: string, facts: StoryFacts, weight = 40, spoils: string | null = null) =>
  story(date, facts, { weight, spoils, subjects: { clubs: ['oakfield'], people: [], habits: [] } });
const result = (date: string, n: number, weight = n, spoils: string | null = null) =>
  report(date, { kind: 'result', matchId: `m${n}`, home: 'oakfield', away: 'fenwick', score: [2, 1], upset: false }, weight, spoils);

it('the front page shows up to five, keeps three in reserve, leads with the highest-ranked story and stays fixed all day', async () => {
  const w = await worldWithPeople(start);
  const stories = Array.from({ length: 8 }, (_, n) => result(start, n + 1));
  const waiting = result(start, 99, 100, 'brabo-waiting');
  w.stories.push(...stories, waiting);
  buildFront(w, start);
  const desk = structuredClone(w.save.worldDesk!);
  // A story that spoils Brabo's match leads the issue; readers drop it until the match is watched (I2).
  expect(desk.front.ids).toEqual([waiting, ...stories.slice(-7).reverse()].map((s) => s.id));
  expect(new Set(desk.used.map((u) => u.id)).size).toBe(desk.used.length);
  w.stories.push(result(start, 100));
  buildFront(w, start);
  expect(w.save.worldDesk).toEqual(desk);
});

it('headlines rotate kinds for three days even when the previous headline is heavier', async () => {
  const w = await worldWithPeople(start);
  const first = result(start, 80);
  const tomorrow = addDays(start, 1);
  const move = report(tomorrow, { kind: 'transfer', personId: 'vale', from: 'fenwick', to: 'oakfield', deadline: false, size: 'small' });
  w.stories.push(first, result(tomorrow, 81), move);
  buildFront(w, start);
  buildFront(w, tomorrow);
  expect(w.save.worldDesk?.front.ids[0]).toBe(move.id);
  const third = addDays(start, 2);
  w.stories.push(result(third, 82));
  buildFront(w, third);
  expect(w.save.worldDesk?.front.ids).toHaveLength(1);
  const fourth = addDays(start, 3);
  const fourthResult = result(fourth, 83);
  w.stories.push(fourthResult);
  buildFront(w, fourth);
  expect(w.save.worldDesk?.front.ids[0]).toBe(fourthResult.id);
});

it('publishes on days 3, 6 and 9, grouping at most 20 visible stories and keeping two seasons', async () => {
  const w = await worldWithPeople(start);
  for (const day of [3, 6, 9]) {
    const date = addDays(start, day - 1);
    w.stories.push(...Array.from({ length: 20 }, (_, n) => result(date, n + 1)));
    const facts: StoryFacts[] = [
      { kind: 'transfer', personId: 'vale', from: 'fenwick', to: 'oakfield', deadline: false, size: 'small' },
      { kind: 'hiring', managerId: 'vale', clubId: 'oakfield' },
      { kind: 'debut', personId: 'jay', clubId: 'oakfield', age: 18 },
      { kind: 'loan-out', habitId: 'stride', clubId: 'oakfield', apps: 3, goals: 2 },
    ];
    w.stories.push(...facts.map((f) => report(addDays(date, -1), f)));
    buildRoundup(w, addDays(date, -1));
    expect(w.save.worldDesk?.roundups.some((r) => r.date === addDays(date, -1))).toBeFalsy();
    buildRoundup(w, date);
    buildRoundup(w, date);
    const issue = w.save.worldDesk?.roundups.at(-1)!;
    expect(issue.date).toBe(date);
    expect(issue.ids).toHaveLength(20);
    const byId = new Map(w.stories.map((s) => [s.id, s]));
    expect([...new Set(issue.ids.map((id) => roundupGroup(byId.get(id)!)))]).toEqual(ROUNDUP_GROUPS.map((g) => g.id));
  }
  expect(w.save.worldDesk?.roundups).toHaveLength(3);
  const previousStart = addDays(start, 4);
  w.oldSeasons.push({ ...w.season, id: w.season.id + 1, start: previousStart });
  w.season = { ...w.season, id: w.season.id + 2, start: addDays(start, 10) };
  buildRoundup(w, addDays(start, 10));
  expect(w.save.worldDesk?.roundups.map((r) => r.date)).toEqual([addDays(start, 5), addDays(start, 8)]);
});

it('the real fold publishes other grounds while Brabo is waiting', async () => {
  const w = await worldWithPeople(start);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  await kickOff(start);
  const save = (await db.fbSave.get('save'))!;
  expect(save.waiting?.length).toBeGreaterThan(0);
  const ids = save.worldDesk!.front.ids;
  expect(ids.length).toBeGreaterThan(0);
  const rows = await db.fbStories.bulkGet(ids);
  expect(rows.some((s) => s?.kind === 'result')).toBe(true);
  const shown = (await loadWorldDesk(addDays(start, 1))).front!.items.map((item) => item.id);
  expect(shown.length).toBeLessThanOrEqual(5);
  expect(rows.filter((s) => s && shown.includes(s.id)).every((s) => s && !s.spoils && !s.subjects.clubs.includes(OWN))).toBe(true);

  const hidden = result(start, 99, 1000, save.waiting![0].id);
  const desk = save.worldDesk!;
  await db.fbStories.put(hidden);
  await db.fbSave.update('save', { worldDesk: {
    ...desk,
    front: { ...desk.front, ids: [hidden.id, ...ids], lines: { ...desk.front.lines, [hidden.id]: 'Brabo won 8–1.' } },
  } });
  const printed = (await loadWorldDesk(addDays(start, 1))).front!;
  expect(printed.items.map((item) => item.id)).toEqual(shown);
  expect(printed.items.map((item) => item.text)).not.toContain('Brabo won 8–1.');
});
