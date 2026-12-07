import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FACTS, type Fact } from '../../src/football/fog/fog';
import type { DeskCard } from '../../src/football/look/scouts';
import { emptyMaster } from '../../src/football/master/state';
import { seedScouts } from '../../src/football/scouts/scouts';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { kitOf } from '../../src/football/look/colours';
import { ScoutsView } from '../../src/screens/football/club/Scouts';

const club = WORLD_CLUBS[4];
const world = { ownTier: 5, clubs: [
  { id: club.id, name: club.name, tier: 5, facts: new Set<Fact>() },
  { id: 'known', name: 'City', tier: 4, facts: new Set(FACTS) },
] };
const scouts = () => { const s = seedScouts({}, 5); s[0].target = club.id; s[0].filled = 1; s[1].target = 'div:3'; s[1].filled = 2; s[2].target = 'abroad'; return s; };
const trip = { field: 'trip' as const, subject: 's1', value: '2026-12-12', on: '2026-12-08', chapter: 1 };
const save = { master: { ...emptyMaster(), fills: [trip] }, lastPlayed: '2026-12-10' };
const view = (o: Partial<Parameters<typeof ScoutsView>[0]> = {}) => html(<ScoutsView scouts={scouts()} world={world} today="2026-12-10" {...o} />);

describe('the scouts as tickets', () => {
  it('is a ticket a scout in the watched club\'s colours, with that crest, the route from Antwerp and "1 of 2"', () => {
    const out = view();
    expect(out.match(/<article class="b12-tkt"/g)).toHaveLength(3);
    expect(out).toContain(`--k:${kitOf(club.id).k}`);
    expect(out).toContain('Antwerp');
    expect(out).toContain(club.city);
    expect(out).toContain('1 of 2');
    expect(out).toContain('2 of 4');
  });
  it('is Brabo orange for a division or abroad, named, with no other club\'s crest', () => {
    const out = view();
    const [, div, abroad] = out.split('<article class="b12-tkt"').slice(1);
    for (const t of [div, abroad]) expect(t).toContain('--k:#ff8a1f');
    expect(div).toContain('Division Three');
    expect(abroad).toContain('The clubs abroad');
    expect((div.match(/b12-plate/g) ?? []).length).toBe(1);
  });
  it('keeps the destination select: three, labelled, 44 px, with the notices', () => {
    const out = view();
    expect(out.match(/<select\b/g)).toHaveLength(3);
    expect(out.match(/<label for="scout-pick-s\d"/g)).toHaveLength(3);
    expect(out).toContain('Mira Osei&#x27;s assignment');
    const s = scouts(); s[1].target = club.id;
    expect(html(<ScoutsView scouts={s} world={world} />)).toContain('Two scouts share this.');
    const idle = scouts(); idle[2].target = 'known';
    expect(html(<ScoutsView scouts={idle} world={world} />)).toContain('Nothing left to find here.');
  });
  it('has a progress bar that says its place in words', () => {
    expect(view()).toMatch(/role="progressbar"[^>]*aria-valuenow="1"/);
  });
  it('adds "Back on 12 Dec" while that date is ahead, and only for that scout', () => {
    const out = view({ save });
    expect(out.match(/Back on 12 Dec/g)).toHaveLength(1);
    expect(view({ save, today: '2026-12-12' })).not.toContain('Back on');
    expect(view()).not.toContain('Back on');
  });
});

describe('on your desk', () => {
  it('says so when nothing has been found', () => {
    expect(view({ desk: [] })).toContain('Your scouts have not found anything yet.');
  });
  const card = (o: Partial<DeskCard> = {}): DeskCard => ({ key: 'k', day: '2026-12-08', where: club.name, crest: club.id, kit: club.id, facts: 'Learned their kit and their rating.', people: [], more: 0, ...o });
  it('shows finds in words: the facts, people by name in their club\'s shirt, ratings and stars only as given', () => {
    const out = view({ desk: [card({ people: [
      { id: 'p1', name: 'Alex Winger', position: 'FW', clubId: club.id, clubName: club.name, rating: 74, stars: 4, link: true },
      { id: 'p2', name: 'Invented Kid', position: 'MF', clubId: null, link: false },
    ] })] });
    expect(out).toContain('On your desk');
    expect(out).toContain('Learned their kit and their rating.');
    expect(out).toContain('href="#/football/world/person?id=p1"');
    expect(out).toContain('Invented Kid');
    expect(out).not.toContain('id=p2');
    expect(out).toContain('Unattached prospect');
    expect(out).toContain('Rated 74');
    expect(out).toContain('4 of 5 stars');
    expect(out.match(/Rated /g)).toHaveLength(1);
    expect(out.match(/of 5 stars/g)).toHaveLength(1);
  });
  it('says "and 8 more" as a link to the club page when the find is one club, and as plain words for a division', () => {
    const people = [{ id: 'p1', name: 'Alex Winger', clubId: club.id, link: false }];
    const one = view({ desk: [card({ people, more: 8 })] });
    expect(one).toMatch(/<a [^>]*href="#\/football\/club-page\?id=[^"]*"[^>]*>and 8 more<\/a>/);
    const div = view({ desk: [card({ people, more: 8, crest: undefined, kit: 'brabo', where: 'Division 3' })] });
    expect(div).toContain('and 8 more');
    expect(div).not.toMatch(/<a [^>]*>and 8 more/);
    expect(view({ desk: [card({ people })] })).not.toContain('more');
  });
  it('has no link inside a link, and no text under 14 px', () => {
    const out = view({ save, desk: [card({ people: [{ id: 'p1', name: 'A B', clubId: club.id, link: true }] })] });
    expect(out).not.toMatch(/<a[^>]*>[^<]*<a/);
    expect(out.replace(/<svg[\s\S]*?<\/svg>/g, '')).not.toMatch(/font-size:\s*(\d|1[0-3])px/);
  });
});
