import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { clubById } from '../../src/football/data/load';
import * as league from '../../src/football/store/league';
import { finishPaused, kickOff, saveWorld } from '../../src/football/store/play';
import { story } from '../../src/football/world/stories';
import type { Person } from '../../src/football/world/types';
import { joinScore } from '../../src/football/look/score';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { worldWithPeople } from './fixture3a';

const date = '2030-03-10';

async function setup() {
  const w = await worldWithPeople(date);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  return w;
}

const renderClub = async (id: string) => html(<ClubPageView d={(await league.loadClubPage(id))!} />);

it('lists results from other grounds and opens the scorers', async () => {
  const w = await setup();
  const [home, away] = [...w.clubs.keys()].filter((id) => id !== 'bra');
  const scorer = { ...[...w.people.values()].find((p) => p.position === 'FW')!, id: 'finch', name: 'Rowan Finch', clubId: home };
  await db.fbPeople.put(scorer);
  await db.fbWorldMatches.put({ id: 'round-12', home, away, comp: 'tiercup', season: w.season.id, day: 12,
    score: [4, 2], scorers: [{ personId: scorer.id, minute: 57 }], cards: [] });
  const out = await renderClub(home);
  expect(out).toContain('Fixtures and results');
  expect(out).toContain(clubById(away).name);
  expect(out).toContain(joinScore(4, 2));
  expect(out).toMatch(/<details[^>]*><summary/);
  expect(out).toContain(`${scorer.name} 57`);
  expect((await league.clubWorld(away)).fixtures[0].id).toBe('round-12');
});

it('lists a waiting Brabo match without its score or dependent news and reveals the result once watched', async () => {
  await setup();
  await kickOff(date);
  const p = (await db.fbSave.get('save'))!.waiting!.find((m) => m.prep.comp === 'league')!;
  const id = p.prep.oppId;
  const result = story(date, { kind: 'result', matchId: p.id, home: p.prep.home, away: p.prep.away, score: [98, 97], upset: false },
    { weight: 80, spoils: p.id, subjects: { clubs: [id], people: [], habits: [] } });
  await db.fbStories.put(result);
  expect(await renderClub(id)).toContain('Watch first');
  expect((await league.clubWorld(id)).news).not.toContainEqual(result);
  await finishPaused({ how: 'assistant', id: p.id });
  await db.fbMatches.update(p.id, { score: [98, 97], watched: false });
  const hidden = (await league.clubWorld(id)).fixtures.find((m) => m.id === p.id)!;
  expect(hidden.score).toBeUndefined();
  expect(hidden.scorers).toEqual([]);
  expect(await renderClub(id)).not.toMatch(/98[–-]97|97[–-]98/);
  await db.fbMatches.update(p.id, { watched: true });
  expect(await renderClub(id)).toMatch(/98[–-]97|97[–-]98/);
  expect((await league.clubWorld(id)).news).toContainEqual(result);
});

it('shows the XI, former players and manager tenures, and opens a retired player’s history', async () => {
  const w = await setup();
  const clubId = [...w.people.values()].find((p) => p.kind === 'manager')!.clubId!;
  const manager = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId === clubId)!;
  const player: Person = {
    id: 'vale', kind: 'player', name: 'Vale Finch', clubId, born: '2004-01-05', nation: 'BE', position: 'DF',
    rating: 99, potential: 99, form: [6, 8], season: { goals: 3, apps: 4, yellows: 0, reds: 0 }, total: { goals: 6, apps: 9 },
    clubs: [{ clubId, from: date }], retired: null, habitId: 'stride',
  };
  const retired = { ...player, id: 'rook', name: 'Rook Lake', retired: w.season.id, clubs: [{ clubId, from: '2030-02-12', to: date }] };
  await db.fbPeople.bulkPut([player, retired, { ...manager, id: 'ex-manager', name: 'Linden Gray', kind: 'free', clubId: null,
    sackedSeason: w.season.id, clubs: [{ clubId, from: '2030-02-12', to: date }] }]);
  const out = await renderClub(clubId);
  expect(out).toContain('Vale Finch');
  expect(out).toContain('Former Brabo');
  expect(out).toContain('Last mark 8.0 out of 10');
  expect(out).toContain('3 goals');
  expect(out).toContain(manager.name);
  expect(out).toContain('Linden Gray');
  expect(out).not.toContain('Rook Lake');
  await db.fbSeasons.put({ ...w.season, id: w.season.id - 1, start: '2030-02-12', playerSummary: { rook: { goals: 5, rating: 81 } } });
  const { loadWorldPerson, WdPersonView } = await import('../../src/screens/football/world/WdPerson');
  const profile = html(<WdPersonView data={(await loadWorldPerson(retired.id))!} />);
  expect(profile).toContain('Retired');
  expect(profile).toContain(clubById(clubId).name);
  expect(profile).toContain('Rating');
  expect(profile).toContain('3 goals');
  expect(profile).toContain('5 goals');
  expect(profile).toContain('81');
  await db.fbPeople.put({ ...player, clubId: 'brabo', clubs: [{ clubId: 'brabo', from: date }] });
  expect((await league.clubWorld('bra')).xi.map((p) => p.id)).toContain(player.id);
});
