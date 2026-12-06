import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { exportData } from '../../src/db/backup';
import { db, TABLES } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { playDue, saveWorld } from '../../src/football/store/play';
import { prune } from '../../src/football/world/retention';
import { OWN } from '../../src/football/store/season';
import { seedPeople } from '../../src/football/world/people';
import { sampleSnapshot, worldWithPeople } from './fixture3a';

const day = '2026-12-06';

it('retains two seasons of detail and exports four simulated seasons under 5 MB', async () => {
  const w = await worldWithPeople(day);
  const sample = sampleSnapshot();
  const clubs = Object.fromEntries([...w.clubs.keys()].filter((id) => id !== OWN)
    .map((id) => [id, sample.clubs[id] ?? sample.clubs.ars]));
  w.people = new Map(seedPeople({ ...sample, clubs }, day).map((p) => [p.id, p]));
  await saveWorld(w, w.save, () => true);

  // Advance through the app's night fold, in batches shorter than its catch-up cap.
  let date = day;
  let save = w.save;
  for (let batch = 0; batch < 12 && save.season < 5; batch++) {
    date = addDays(date, 14);
    await playDue(atOn(date, 240));
    save = (await db.fbSave.get('save'))!;
  }
  expect(save.season).toBe(5);
  if (!(await db.fbWorldMatches.where('season').equals(5).count())) {
    date = addDays(date, 1);
    await playDue(atOn(date, 240));
  }

  const [matches, seasons, stories] = await Promise.all([
    db.fbWorldMatches.toArray(), db.fbSeasons.toArray(), db.fbStories.toArray(),
  ]);
  expect([...new Set(matches.map((m) => m.season))].sort()).toEqual([4, 5]);
  expect(matches.filter((m) => m.season === 4).length).toBeGreaterThan(1000);
  const firstRetained = seasons.find((s) => s.id === 4)!.start;
  const currentStart = seasons.find((s) => s.id === 5)!.start;
  expect(stories.some((s) => s.date >= currentStart)).toBe(true);
  expect(stories.some((s) => s.date >= firstRetained && s.date < currentStart)).toBe(true);
  expect(stories.every((s) => s.date >= firstRetained)).toBe(true);
  for (const old of seasons.filter((s) => s.id < 4)) {
    expect(old.summary?.tables).toEqual(old.final?.tables);
    expect(old.summary?.topScorers).toHaveLength(10);
    const goals = old.summary!.topScorers.map((p) => p.goals);
    expect(goals).toEqual([...goals].sort((a, b) => b - a));
    expect(goals.at(-1)).toBeGreaterThan(0);
  }

  const backup = await exportData();
  expect(Object.keys(backup.tables).sort()).toEqual([...TABLES].sort());
  const bytes = Buffer.byteLength(JSON.stringify(backup), 'utf8');
  console.info(`Four-season JSON backup: ${bytes.toLocaleString('en-US')} bytes`);
  expect(bytes).toBeLessThan(5_000_000);
}, 120_000);

it('archives scorer totals before deleting detail and preserves the summary on rerun', async () => {
  const w = await worldWithPeople(day);
  await db.fbSeasons.bulkPut([1, 2, 3].map((id) => ({ ...w.season, id, start: addDays(day, 28 * (id - 1)) })));
  await db.fbWorldMatches.put({
    id: 'fixture-old-match', season: 1, day: 2, comp: 'league', home: 'ars', away: 'bay', score: [3, 0], cards: [],
    scorers: [{ personId: 'test-a', minute: 12 }, { personId: 'test-a', minute: 35 }, { personId: 'test-b', minute: 83, own: true }],
  });
  await prune({ season: 3 });
  const archive = (await db.fbSeasons.get(1))?.summary;
  expect(archive?.topScorers).toEqual([{ personId: 'test-a', goals: 2 }]);
  expect(await db.fbWorldMatches.get('fixture-old-match')).toBeUndefined();
  await prune({ season: 3 });
  expect((await db.fbSeasons.get(1))?.summary).toEqual(archive);
});
