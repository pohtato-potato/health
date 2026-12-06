import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { foundClub } from '../../src/football/store/save';
import type { FbNews, FbSeason } from '../../src/football/store/tables';
import { prune } from '../../src/football/world/retention';
import type { Person } from '../../src/football/world/types';
import { WdPersonView, loadWorldPerson } from '../../src/screens/football/world/WdPerson';

let n = 0;
beforeEach(() => setDatabase(new HealthDB(`fb-news-retention-${++n}`)));

const start = (season: number) => addDays('2030-01-01', (season - 1) * 40);
const seasonRow = (id: number) => ({ id, start: start(id), tierOf: {}, dates: {}, results: {}, fixtures: {}, deductions: {} }) as unknown as FbSeason;
const KINDS: FbNews['kind'][] = ['world', 'club', 'roundup', 'press'];

it('after the 3rd season turn only two seasons of news remain, older ones folded into the summary', async () => {
  await db.open();
  await foundClub('2030-01-01', { shirt: 'H1', crest: 'a' });
  const person: Person = {
    id: 'p1', kind: 'player', clubId: 'oak', name: 'Milo Vale', born: '2000-01-01', nation: 'NL', position: 'FW', rating: 50, potential: 60,
    form: [], season: { goals: 0, yellows: 0, reds: 0, apps: 0 }, total: { goals: 0, apps: 0 }, clubs: [{ clubId: 'oak', from: '2030-01-01' }], retired: null,
  };
  await db.fbPeople.put(person);
  await db.fbSeasons.bulkPut([1, 2, 3, 4].map(seasonRow));
  const news: FbNews[] = [1, 2, 3, 4].flatMap((s) => Array.from({ length: 14 }, (_, i) => ({
    id: `s${s}:n${i}`, date: addDays(start(s), i), kind: KINDS[i % 4], text: `Season ${s} item ${i}`,
  })));
  await db.fbMatches.put({ id: 'old-match', date: start(1), season: 1, comp: 'league', home: 'bra', away: 'oak', opp: 'oak', credits: [], xi: [] } as never);
  await db.fbNews.bulkPut([...news, { id: 'old-match:papers', date: start(1), kind: 'club', text: 'The line for the papers', matchId: 'old-match', answered: 1 }]);
  const save = (await db.fbSave.get('save'))!;
  await db.fbSave.put({ ...save, season: 4, worldDesk: {
    front: { date: start(4), ids: [] },
    roundups: [1, 2, 3, 4].map((s) => ({ date: start(s), ids: [] })),
    used: [1, 2, 3, 4].map((s) => ({ id: `line${s}`, date: start(s) })),
  } });

  await prune({ season: 4 });
  const left = await db.fbNews.toArray();
  
  // A pruned season's match keeps its own lines for its page; everything else older is folded away.
  expect(left.filter((x) => x.date < start(3)).map((x) => x.id)).toEqual(['old-match:papers']);
  expect(left).toHaveLength(29);
  const s1 = (await db.fbSeasons.get(1))!.summary!.news!;
  expect(s1.counts).toEqual({ world: 4, club: 4, roundup: 3, press: 3 });
  expect(s1.top).toHaveLength(10);
  expect(s1.top.every((t) => t.startsWith('Season 1'))).toBe(true);
  expect((await db.fbSeasons.get(2))!.summary!.news!.top.every((t) => t.startsWith('Season 2'))).toBe(true);
  expect((await db.fbSeasons.get(3))!.summary).toBeUndefined();

  const desk = (await db.fbSave.get('save'))!.worldDesk!;
  expect(desk.roundups.map((r) => r.date)).toEqual([start(3), start(4)]);
  expect(desk.used.map((u) => u.id)).toEqual(['line3', 'line4']);

  const folded = await db.fbSeasons.get(1);
  await prune({ season: 4 });
  expect((await db.fbSeasons.get(1))?.summary).toEqual(folded?.summary);

  // The history book still renders, with the season record from the summary.
  const out = html(<WdPersonView data={(await loadWorldPerson('p1'))!} />);
  expect(out).toContain('Milo Vale');
});
