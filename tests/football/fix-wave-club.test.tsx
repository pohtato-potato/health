import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { hrefFor } from '../../src/football/look/linkText';
import * as league from '../../src/football/store/league';
import { saveWorld } from '../../src/football/store/play';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { worldWithPeople } from './fixture3a';

const date = '2030-03-10';

describe('a person opened from a club page goes back to that club', () => {
  it('hrefFor adds the club the person was opened from', () => {
    expect(hrefFor({ kind: 'person', id: 'p:a', club: 'ars' })).toBe('#/football/world/person?id=p%3Aa&club=ars');
    expect(hrefFor({ kind: 'person', id: 'p:a' })).toBe('#/football/world/person?id=p%3Aa');
  });
  it('every person link on the page, cards and manager included, carries &club=', async () => {
    const w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
    const club = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId && p.clubId !== 'brabo')!.clubId!;
    const out = html(<ClubPageView d={(await league.loadClubPage(club))!} />);
    const links = [...out.matchAll(/href="(#\/football\/world\/person\?[^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(5);
    for (const l of links) expect(l).toContain(`&amp;club=${encodeURIComponent(club)}`.replace('&amp;', '&amp;'));
  });
});

describe('a club page with an id that is not in the world', () => {
  it('says so in a plain line instead of throwing', async () => {
    const w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
    const d = await league.loadClubPage('no-such-club');
    expect(d).not.toBeNull();
    expect(html(<ClubPageView d={d!} />)).toContain('That club isn&#x27;t in this world.');
  });
});

describe('the manager\'s time in the job', () => {
  it('a manager there since the world began is "In charge from before" the snapshot day, never ISO, never "0 days"', async () => {
    const w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
    const club = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId && p.clubId !== 'brabo')!.clubId!;
    const out = html(<ClubPageView d={(await league.loadClubPage(club))!} />).replace(/<[^>]+>/g, ' ');
    expect(out).toContain('In charge from before');
    expect(out).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(out).not.toContain('days in the job');
  });
  it('a manager who came later reads "N days in the job · since 9 Dec"', async () => {
    const w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
    const club = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId && p.clubId !== 'brabo')!.clubId!;
    const boss = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId === club)!;
    await db.fbPeople.put({ ...boss, clubs: [{ clubId: club, from: '2020-01-01', to: '2029-12-01' }, { clubId: club, from: '2029-12-09' }] });
    const out = html(<ClubPageView d={(await league.loadClubPage(club))!} />).replace(/<[^>]+>/g, ' ');
    expect(out).toMatch(/\d+ days? in the job · since 9 Dec 2029/);
  });
  it('past managers have formatted dates too', async () => {
    const w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
    const club = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId && p.clubId !== 'brabo')!.clubId!;
    const boss = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId === club)!;
    await db.fbPeople.put({ ...boss, clubs: [{ clubId: club, from: '2029-12-09' }] });
    await db.fbPeople.put({ ...boss, id: 'old-boss', name: 'Old Boss', kind: 'free', clubId: null, sackedSeason: 1, clubs: [{ clubId: club, from: '2020-01-01', to: '2029-12-08' }] });
    const out = html(<ClubPageView d={(await league.loadClubPage(club))!} />).replace(/<[^>]+>/g, ' ');
    expect(out).toContain('Old Boss');
    expect(out).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});

describe('Brabo\'s own club page', () => {
  it('has no met / never met in its bar', async () => {
    const w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
    const d = await league.loadClubPage('bra');
    const bar = html(<ClubPageView d={d!} />).replace(/<[^>]+>/g, ' ');
    expect(bar).not.toContain('never met');
    expect(bar).not.toMatch(/\bmet\b/);
  });
});
