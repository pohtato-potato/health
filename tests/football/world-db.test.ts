import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, expect, it } from 'vitest';
import { db, HealthDB, setDatabase, TABLES } from '../../src/db/db';
import { loadWorld, saveWorld } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import type { FbNews } from '../../src/football/store/tables';
import type { Person, Story, WorldMatch } from '../../src/football/world/types';

const first = '2026-11-06';
let n = 0;

beforeEach(() => {
  setDatabase(new HealthDB(`fb-world-${++n}`));
});

it('declares the v19 world tables and includes them in backups', async () => {
  await db.open();
  expect(db.verno).toBe(21);
  const schemas = {
    fbPeople: ['id', 'clubId', 'kind'],
    fbWorldMatches: ['id', 'season', 'day', 'comp'],
    fbStories: ['id', 'date', 'kind'],
  };
  for (const [name, keys] of Object.entries(schemas)) {
    const { primKey, indexes } = db.table(name).schema;
    expect([primKey.name, ...indexes.map((index) => index.name)]).toEqual(keys);
    expect(TABLES).toContain(name);
  }
});

it('keeps existing news when opening a v18 database at v20', async () => {
  const legacy = new Dexie(db.name);
  legacy.version(18).stores({ fbNews: 'id, date, kind' });
  const news: FbNews = { id: 'old-news', date: first, kind: 'club', text: 'The ground opens.' };
  try {
    await legacy.table('fbNews').put(news);
  } finally {
    legacy.close();
  }

  await db.open();
  expect(db.verno).toBe(21);
  expect(await db.fbNews.get(news.id)).toEqual(news);
});

it('loads people and saves world rows through the World round-trip', async () => {
  await db.open();
  await foundClub(first, { shirt: 'H1', crest: 'a' });
  const save = (await db.fbSave.get('save'))!;
  const person: Person = {
    id: 'p1', kind: 'player', clubId: 'c1', name: 'Milo Vale', born: '2000-01-01',
    nation: 'NL', position: 'FW', rating: 50, potential: 60, form: [],
    season: { goals: 0, yellows: 0, reds: 0, apps: 0 }, total: { goals: 0, apps: 0 },
    clubs: [{ clubId: 'c1', from: first }], retired: null,
  };
  const match: WorldMatch = {
    id: 'm1', season: 1, day: 1, comp: 'league', home: 'c1', away: 'c2', score: [1, 0],
    scorers: [{ personId: person.id, minute: 25 }], cards: [],
  };
  const story: Story = {
    id: 's1', date: first, kind: 'result', subjects: { clubs: ['c1', 'c2'], people: [person.id], habits: [] },
    weight: 50, facts: { kind: 'result', matchId: match.id, home: match.home, away: match.away,
      score: match.score, upset: false }, spoils: null,
  };
  await db.fbPeople.put(person);
  await db.fbWorldMatches.put(match);
  await db.fbStories.put(story);

  const world = await loadWorld(save, first);
  expect([...world.people.values()]).toEqual([person]);
  expect(world.worldMatches).toEqual([]);
  expect(world.stories).toEqual([]);

  // A row that did not change in this fold keeps edits made after it was loaded.
  await db.fbPeople.update(person.id, { known: true });
  const newPerson = { ...person, id: 'p2' };
  world.people.set(newPerson.id, newPerson);
  await db.fbWorldMatches.clear();
  await db.fbStories.clear();
  world.worldMatches.push(match);
  world.stories.push(story);
  expect(await saveWorld(world, save, () => true)).toBe(true);

  const reloaded = await loadWorld((await db.fbSave.get('save'))!, first);
  expect([...reloaded.people.values()]).toEqual([{ ...person, known: true }, newPerson]);
  expect(await db.fbWorldMatches.toArray()).toEqual([match]);
  expect(await db.fbStories.toArray()).toEqual([story]);
});
