import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { loadClubPage, loadLeague, loadLeagueNews } from '../../src/football/store/league';
import { finishPaused, kickOff, saveWorld } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { LeagueView } from '../../src/screens/football/league/LeagueHome';
import { Table } from '../../src/screens/football/league/Table';
import { worldWithPeople } from './fixture3a';

it('waiting night leaks nothing', async () => {
  const date = '2030-03-10';
  const today = addDays(date, 1);
  const w = await worldWithPeople(date);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  await kickOff(date);
  const waiting = (await db.fbSave.get('save'))!.waiting!.find((p) => p.prep.comp === 'league')!;
  const opp = waiting.prep.oppId;
  const tier = waiting.prep.braboTier;
  const league = (await loadLeague())!;
  const waitingTable = html(<Table tier={tier} rows={league.tables[tier]} />);
  expect(league.tables[tier].find((r) => r.id === OWN)?.p).toBe(0);
  expect(league.tables[tier].some((r) => r.p > 0)).toBe(true);

  const secret = 'Brabo beat Northbridge 8–1.';
  const other = 'Oakfield beat Fenwick 3–2.';
  await db.fbNews.bulkPut([
    { id: 'kick-off', kind: 'back', matchId: waiting.id, clubId: opp, date: today, text: secret },
    { id: 'other-ground', kind: 'world', matchId: 'other-fixture', date: today, text: other },
  ]);
  const renderNews = async () => html(<LeagueView l={league} view="news" n={await loadLeagueNews(today)} />);
  const renderClub = async () => html(<ClubPageView d={(await loadClubPage(opp))!} />);
  expect(await renderNews()).toContain(other);
  expect.soft(await renderNews()).not.toContain(secret);
  expect(await renderNews()).not.toContain('A rival is born');
  expect.soft(await renderClub()).not.toContain(secret);

  // A dependent fixture can make the assistant settle the match before the owner has seen it.
  const match = (await finishPaused({ how: 'assistant', id: waiting.id }))!;
  expect(match.watched).toBe(false);
  const after = (await loadLeague())!;
  expect.soft(html(<Table tier={tier} rows={after.tables[tier]} />)).toBe(waitingTable);
  await db.fbSeasons.update(after.season.id, {
    results: { ...after.season.results, [tier]: after.season.results[tier].map(({ home, away, score }) => ({ home, away, score })) },
  });
  expect((await loadLeague())!.tables[tier]).toEqual(league.tables[tier]);
  expect.soft(await renderClub()).toContain('<b>0</b><span>Won</span></div><div><b>0</b><span>Drawn</span></div><div><b>0</b><span>Lost');
  expect.soft(await renderNews()).not.toContain(secret);

  await db.fbMatches.update(match.id, { watched: true });
  expect((await loadLeague())!.tables[tier].find((r) => r.id === OWN)?.p).toBe(1);
  expect(await renderNews()).toContain(secret);
});
