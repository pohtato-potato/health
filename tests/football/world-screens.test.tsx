import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { expect, it } from 'vitest';
import { FootballNav, SECTIONS } from '../../src/screens/football/FootballHome';
import { WdHomeView } from '../../src/screens/football/world/WdHome';
import { WdClubsView } from '../../src/screens/football/world/WdClubs';
import { WdRoundupView } from '../../src/screens/football/world/WdRoundup';

it('quiet day', () => {
  const out = html(<WdHomeView front={null} />);
  expect(out).toContain('A quiet day around the world.');
  expect(out).not.toMatch(/Headline|Around the world|snapshot taken/);
});

it('the section bar lists Tonight, Club, World, League and Story', () => {
  expect(SECTIONS.map((s) => s.label)).toEqual(['Tonight', 'Club', 'World', 'League', 'Story']);
  expect(html(<FootballNav section="world" />)).toContain('href="#/football/world" aria-current="page">World');
});

it('the front page shows the headline, lines and the snapshot disclosure', () => {
  const out = html(<WdHomeView front={{ date: '2030-03-10', items: [
    { id: 'a', text: 'Oakfield beat Fenwick 3–2.', group: 'results' },
    { id: 'b', text: 'Alex Vale joined Northbridge.', group: 'moves' },
  ] }} taken="2030-02-20" />);
  expect(out.indexOf('Oakfield beat Fenwick')).toBeLessThan(out.indexOf('Alex Vale joined Northbridge'));
  expect(out).toContain('Real squads as of the snapshot taken on 20 Feb 2030; the world has gone its own way since.');
});

it('round-up editions can be read back and clubs link to their own pages', () => {
  const roundup = html(<WdRoundupView issues={[{ date: '2030-03-12', items: [
    { id: 'a', text: 'Oakfield beat Fenwick 3–2.', group: 'results' },
    { id: 'b', text: 'Alex Vale joined Northbridge.', group: 'moves' },
  ] }]} />);
  expect(roundup).toContain('Results that mattered');
  expect(roundup).toContain('Moves');
  const clubs = html(<WdClubsView divisions={[{ tier: 2, name: 'Division Two', clubs: [{ id: 'oakfield', name: 'Oakfield' }] }]} />);
  expect(clubs).toContain('Division Two');
  expect(clubs).toContain('href="#/football/club-page?id=oakfield');
});
