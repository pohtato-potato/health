import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { clubById } from '../../src/football/data/load';
import { managerQuote } from '../../src/football/look/clubPageQuote';
import { squadNumbers } from '../../src/football/look/clubPageNumbers';
import * as league from '../../src/football/store/league';
import { saveWorld } from '../../src/football/store/play';
import type { Person } from '../../src/football/world/types';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { loadWorldPerson } from '../../src/screens/football/world/WdPerson';
import { worldWithPeople } from './fixture3a';

const date = '2030-03-10';
const text = (out: string) => out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const page = async (id: string) => html(<ClubPageView d={(await league.loadClubPage(id))!} />);

async function setup() {
  const w = await worldWithPeople(date);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  const club = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId && p.clubId !== 'brabo')!.clubId!;
  return { w, club };
}
const mk = (id: string, club: string, position: Person['position'], rating: number, over: Partial<Person> = {}): Person => ({
  id, kind: 'player', clubId: club, name: `Aldo Test${id}`, born: '2000-01-01', nation: 'EN', position, rating, potential: rating, form: [6, 8],
  season: { goals: 0, yellows: 0, reds: 0, apps: 3 }, total: { goals: 0, apps: 9 }, clubs: [{ clubId: club, from: date }], retired: null, ...over,
});

describe('a club\'s page, in order', () => {
  it('club bar, manager, eleven, star, squad by line, then what the page held before', async () => {
    const { club } = await setup();
    const out = await page(club);
    const at = (s: string) => out.indexOf(s);
    const order = ['b12-cp-bar', 'aria-label="Manager"', 'aria-label="Their likely eleven"', 'aria-label="The one to watch"', 'aria-label="Squad"', 'aria-label="Ground"', 'aria-label="Head to head"', 'aria-label="Fixtures and results"'];
    order.forEach((s, i) => { expect(at(s), s).toBeGreaterThan(-1); if (i) expect(at(s), s).toBeGreaterThan(at(order[i - 1])); });
    expect(out).toContain('Read the');
    expect(text(out)).toContain('Founded');
    expect(text(out)).toContain('Known');
  });
  it('drops the kit and crest fact, and shows the club\'s colours whatever is known', async () => {
    const { club } = await setup();
    const out = await page(club);
    expect(out).not.toContain('Kit and crest');
    expect(out).toContain(`--k:`);
    expect(out).toContain('b12-p46');
  });
  it('the squad is by line, three across, every card opening the person, the full name its label', async () => {
    const { club } = await setup();
    const out = await page(club);
    expect(out).toContain('b12-cp-row');
    expect(out).toMatch(/<a class="b12-cp-card" href="#\/football\/world\/person\?id=[^"]+"[^>]*aria-label="[^"]+, (Forward|Midfielder|Defender|Goalkeeper), rated \d+ out of 100/);
    expect(out).toMatch(/title="[A-Z][^"]+ [^"]+"/);
    expect(out).toContain('82 and up'); // the rating key
    const css = readFileSync('src/styles/fb-b12-club.css', 'utf8');
    expect(css).toMatch(/\.b12-cp-row\s*\{[^}]*repeat\(3, minmax\(0, 1fr\)\)/);
    expect(css).not.toMatch(/overflow-x:\s*(auto|scroll)/);
  });
  it('the star is ringed on the pitch and has his own card; shirt numbers match the person page', async () => {
    const { club } = await setup();
    const out = await page(club);
    expect(out).toContain('b12-star');
    expect(out).toContain('the one to watch');
    const d = (await league.loadClubPage(club))!;
    const star = d.world.xi.slice().sort((a, b) => b.rating - a.rating || b.season.goals - a.season.goals || a.name.localeCompare(b.name))[0];
    const data = (await loadWorldPerson(star.id))!;
    expect(data.number).toBe(squadNumbers(d.world.everyone).get(star.id));
    expect(out).toContain(`aria-label="The one to watch"`);
    expect(text(out)).toContain(star.name);
  });
});

describe('the manager', () => {
  it('is linked, with days in the job and the line his own page picks', async () => {
    const { w, club } = await setup();
    const manager = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId === club)!;
    const d = (await league.loadClubPage(club))!;
    const out = html(<ClubPageView d={d} />);
    expect(out).toContain(`href="#/football/world/person?id=${encodeURIComponent(manager.id)}&amp;club=${encodeURIComponent(club)}"`);
    expect(out).toContain('In charge from before');
    const person = (await loadWorldPerson(manager.id))!;
    if (person.manager?.quote) expect(d.quote?.text).toBe(person.manager.quote.text);
    expect(d.quote?.text).toBeTruthy();
    expect(text(out)).toContain(d.quote!.text.slice(0, 20));
  });
  it('past managers stay, linked; a club with none in charge says Vacant', async () => {
    const { w, club } = await setup();
    const manager = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId === club)!;
    await db.fbPeople.put({ ...manager, id: 'ex-boss', name: 'Linden Gray', kind: 'free', clubId: null, sackedSeason: w.season.id, clubs: [{ clubId: club, from: '2030-02-12', to: date }] });
    await db.fbPeople.put({ ...manager, clubs: manager.clubs.map((c) => ({ ...c, to: date })) });
    const out = await page(club);
    expect(text(out)).toContain('Vacant');
    expect(out).toContain(`href="#/football/world/person?id=ex-boss&amp;club=${club}"`);
    expect(out).toContain('Linden Gray');
  });
});

describe('the last three', () => {
  it('shows only what the table may show: an unwatched Brabo match is not in a place or a form', async () => {
    const { club } = await setup();
    const d = (await league.loadClubPage(club))!;
    expect(html(<ClubPageView d={d} />)).not.toContain('Last three results');
    expect(managerQuote({ save: undefined, name: 'x', clubId: club, today: date, matches: [], watched: () => true, waitingClubs: [] }).text).toBeTruthy();
  });
});

describe('a former Brabo player and Brabo\'s own scale', () => {
  it('is in the spotlight with his rating out of 20, labelled; world players are out of 100', async () => {
    const { club } = await setup();
    await db.fbPeople.put(mk('vale', club, 'FW', 70, { name: 'Vale Finch', habitId: 'stride' }));
    const out = await page(club);
    expect(out).toContain('aria-label="Former Brabo player"');
    expect(text(out)).toMatch(/Former Brabo\s+Vale Finch/);
    expect(out).toMatch(/Vale Finch, Forward, rated \d+ out of 20/);
    expect(out).toContain('/20');
    expect(out).toContain('out of 100');
  });
});

describe('clubs with few or no people', () => {
  it('a club with no players shows no pitch and no empty shells', async () => {
    const { club } = await setup();
    await db.fbPeople.where('clubId').equals(club).delete();
    const out = await page(club);
    for (const s of ['Their likely eleven', 'The one to watch', 'b12-cp-row', 'Former Brabo player', 'aria-label="Manager"']) expect(out).not.toContain(s);
    expect(out).toContain('b12-cp-bar');
  });
  it('fewer than eleven players: the squad by line, no pitch', async () => {
    const { club } = await setup();
    const keep = (await db.fbPeople.where('clubId').equals(club).toArray()).filter((p) => p.kind === 'player').slice(0, 5).map((p) => p.id);
    await db.fbPeople.where('clubId').equals(club).filter((p) => p.kind === 'player' && !keep.includes(p.id)).delete();
    const out = await page(club);
    expect(out).not.toContain('Their likely eleven');
    expect(out).toContain('b12-cp-card');
  });
  it('Brabo\'s own page still works, on the 20-point scale, with no pitch', async () => {
    await setup();
    await db.fbPeople.put(mk('sign', 'brabo', 'MF', 70, { name: 'Sam Signed' }));
    const out = await page('bra');
    expect(out).not.toContain('Their likely eleven');
    expect(out).toMatch(/Sam Signed, Midfielder, rated \d+ out of 20/);
    expect(out).toContain('Open the Club tab');
  });
  it('an unknown or pool club does not crash', async () => {
    await setup();
    const some = (await db.fbClubs.toArray()).find((c) => !c.id.startsWith('b'))!;
    expect(clubById(some.id)).toBeTruthy();
    expect(await page(some.id)).toContain('b12-cp-bar');
  });
});

describe('the club bar', () => {
  it('shows the last three as lettered chips with their words, oldest first', async () => {
    const { ClubBar } = await import('../../src/screens/football/b12/clubpage/Parts');
    const out = html(<ClubBar id="ars" name="Northgate" line="Division Three · 5th" last={['W', 'L', 'D']} />);
    expect(out).toContain('aria-label="Last three results"');
    expect(out.match(/aria-label="(Won|Lost|Drew)"/g)).toEqual(['aria-label="Won"', 'aria-label="Lost"', 'aria-label="Drew"']);
    expect(html(<ClubBar id="ars" name="Northgate" line="x" last={[]} />)).not.toContain('Last three');
  });
});
