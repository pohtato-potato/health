import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { emptyMaster, type Fill } from '../../src/football/master/state';
import { saveWorld, type World } from '../../src/football/store/play';
import type { AwardIssue, StoredMatch } from '../../src/football/store/tables';
import type { Person } from '../../src/football/world/types';
import { loadAwardsPage, loadWorldAwards, WdAwardsView, type AwardsExtras } from '../../src/screens/football/world/WdAwards';
import { worldWithPeople } from './fixture3a';

const text = (out: string) => out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const row = (id: string, value: number, habit = false, name = `Name ${id}`) => ({ id, name, habit, value });
const fill = (subject: string, value: string, detail?: string): Fill => ({ field: 'award', subject, value, detail, on: '2030-03-02', chapter: 1 });
const month = (date: string, awards: AwardIssue['awards']): AwardIssue => ({ date, season: 2, period: 'month', awards });
const view = (issues: AwardIssue[], extras: Partial<AwardsExtras> = {}) => html(<WdAwardsView issues={issues} extras={extras} />);

const awards: AwardIssue['awards'] = [
  { award: 'player', tier: 3, ranked: [row('a', 41.2, false, 'Ansel Cray'), row('b', 38, false, 'Bo Quill'), row('c', 30.5, false, 'Cal Reed')] },
  { award: 'player', tier: 1, ranked: [row('d', 44, false, 'Dee Marsh')] },
  { award: 'boot', ranked: [row('walk', 9, true, 'Morning Walk'), row('e', 8, false, 'Eli Voss'), row('f', 6, false, 'Fay Holt')] },
];
const clubOf = { a: 'ars', b: 'bar', c: 'bay', d: 'liv', e: 'ars' };

describe('the awards page', () => {
  it('names an issue dated the 1st for the month before it', () => {
    const out = text(view([month('2030-03-01', awards)], { clubOf }));
    expect(out).toContain('February awards');
    expect(out).not.toContain('March awards');
  });
  it('a gold-banded card per award, the winner first and second and third under him, units in words', () => {
    const out = view([month('2030-03-01', awards)], { clubOf, braboTier: 3 });
    const t = text(out);
    expect(out).toContain('b12-aw-t');
    expect(t).toContain('Top scorer of the month');
    expect(t).toContain('9 goals');
    expect(t).toContain('Second · 8 goals');
    expect(t).toContain('Third · 6 goals');
    expect(t).toContain('41.2 in match marks');
    expect(out.indexOf('Morning')).toBeLessThan(out.indexOf('Eli'));
  });
  it('explains match marks once', () => {
    const out = text(view([month('2030-03-01', awards), month('2030-02-01', awards)], { clubOf, braboTier: 3 }));
    expect(out.match(/Match marks add up/g)).toHaveLength(1);
  });
  it('a habit winner wears Brabo\'s shirt and links to the habit page; a world player to his page', () => {
    const out = view([month('2030-03-01', awards)], { clubOf, braboTier: 3 });
    expect(out).toContain('href="#/football/player?id=walk"');
    expect(out).toContain('fill="#ff8a1f"');
    expect(out).toContain('href="#/football/world/person?id=e"');
    expect(text(out)).toContain('Brabo United');
  });
  it('a person who is missing still shows by name, without a link', () => {
    const out = view([month('2030-03-01', [{ award: 'boot', ranked: [row('gone', 9, false, 'Gil Hart')] }])], {});
    expect(text(out)).toContain('Gil Hart');
    expect(out).not.toContain('id=gone');
  });
  it('Brabo\'s division is open and the other divisions\' players are folded', () => {
    const out = view([month('2030-03-01', awards)], { clubOf, braboTier: 3 });
    const folded = out.slice(out.indexOf('b12-aw-more'));
    expect(folded).toContain('Dee');
    expect(folded).toContain('other division');
    expect(out.slice(0, out.indexOf('b12-aw-more'))).not.toContain('Dee');
    expect(out.slice(0, out.indexOf('b12-aw-more'))).toContain('Ansel');
  });
  it('the newest issue is open and older ones fold', () => {
    const out = view([month('2030-03-01', awards), month('2030-02-01', awards)], { clubOf, braboTier: 3 });
    const issues = [...out.matchAll(/<details class="b12-aw-issue"( open="")?/g)].map((m) => !!m[1]);
    expect(issues).toEqual([true, false]);
  });
});

describe('open slots and the storymaster\'s fills', () => {
  const some: AwardIssue['awards'] = [{ award: 'boot', ranked: [row('e', 8, false, 'Eli Voss')] }];
  it('manager and goal of the month say "Not given yet" until filled', () => {
    const out = text(view([month('2030-03-01', some)], {}));
    expect(out).toContain('Manager of the month');
    expect(out).toContain('Goal of the month');
    expect(out.match(/Not given yet/g)).toHaveLength(2);
  });
  it('a season has only the goal slot', () => {
    const out = text(view([{ date: '2030-05-30', season: 2, period: 'season', awards: some }], {}));
    expect(out.match(/Not given yet/g)).toHaveLength(1);
    expect(out).toContain('Goal of the season');
  });
  it('a fill takes its slot, with its line on why, and links the winner when exactly one person has the name', () => {
    const people = [{ id: 'p1', name: 'Ada Frost' }, { id: 'p2', name: 'Bo Dunn' }, { id: 'p3', name: 'Bo Dunn' }];
    const fills = [fill('month:2030-02:goal', 'Ada Frost', 'From 25 yards'), fill('month:2030-02:manager', 'Bo Dunn')];
    const out = view([month('2030-03-01', some)], { fills, people, clubOf: { p1: 'ars' } });
    expect(text(out)).toContain('From 25 yards');
    expect(text(out)).not.toContain('Not given yet');
    expect(out).toContain('href="#/football/world/person?id=p1"');
    expect(out).not.toContain('id=p2');
    expect(out).not.toContain('id=p3');
    expect(text(out)).toContain('Bo Dunn');
  });
  it('a fill never replaces what the app awarded', () => {
    const out = text(view([month('2030-03-01', some)], { fills: [fill('month:2030-02:boot', 'Someone Else')], clubOf: { e: 'ars' } }));
    expect(out).toContain('Eli Voss');
    expect(out).not.toContain('Someone Else');
  });
  it('a month with no issue gets its own card', () => {
    const out = text(view([month('2030-03-01', some)], { fills: [fill('month:2030-01:goal', 'Ada Frost', 'A header')] }));
    expect(out).toContain('January');
    expect(out).toContain('Ada Frost');
    expect(out).toContain('A header');
  });
});

describe('before the first awards', () => {
  it('shows the cabinet, the days to the 1st, and who leads the goals', () => {
    const out = view([], { today: '2030-03-10', race: [{ id: 'x', name: 'Ada Frost', goals: 9, club: 'ars', habit: false, share: 1 }] });
    expect(out).toContain('fb-room-trophy');
    expect(text(out)).toContain('22 days to go');
    expect(text(out)).toContain('Ada Frost leads the goals with 9');
    expect(text(out)).toContain('The race for top scorer');
    expect(text(out)).not.toContain('No awards yet');
  });
  it('with no goals it still stands', () => {
    const out = text(view([], { today: '2030-03-31' }));
    expect(out).toContain('1 day to go');
    expect(out).toContain('No goals yet');
  });
  it('looks right with no painting: the cabinet holds its own colour and its words sit under it', () => {
    const css = readFileSync('src/styles/fb-b12-people.css', 'utf8');
    expect(css).toMatch(/\.b12-aw-art\s*\{[^}]*background:\s*radial-gradient/);
    const out = view([], { today: '2030-03-10' });
    expect(out.indexOf('b12-aw-art')).toBeLessThan(out.indexOf('<figcaption'));
  });
});

describe('the race for top scorer', () => {
  let w: World;
  const date = '2030-03-10';
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-03-12T12:00:00'));
    w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  });
  afterEach(() => { vi.useRealTimers(); });

  const club = () => [...w.people.values()].find((p) => p.kind === 'player' && p.clubId && p.clubId !== 'bra' && p.clubId !== 'brabo')!.clubId!;
  const scorer = async (id: string, name: string, goals: number, patch: Partial<Person> = {}) => {
    const base = [...w.people.values()].find((p) => p.kind === 'player' && p.clubId === club())!;
    const p = { ...base, id, name, clubId: club(), season: { goals, yellows: 0, reds: 0, apps: 5, marks: 30 }, total: { goals, apps: 5 }, ...patch } as Person;
    await db.fbPeople.put(p);
    return p;
  };
  const unseen = (id: string, scorerId: string, n: number) => ({
    id, date, season: 1, day: 1, comp: 'league', home: 'bra', away: club(), opp: club(), braboHome: true, score: [0, n], result: 'L',
    watched: false, ended: 'assistant', events: { chances: [] }, xi: [],
    credits: Array.from({ length: n }, (_, i) => ({ i, kind: 'opp-goal', player: scorerId, name: 'x', line: '' })),
  }) as unknown as StoredMatch;

  it('is the top five by goals across the world, ties by name', async () => {
    for (const [id, name, g] of [['r1', 'Zed Abel', 12], ['r2', 'Abe Cole', 12], ['r3', 'Cy Dunn', 20], ['r4', 'Di Eden', 11], ['r5', 'Ed Fox', 10], ['r6', 'Flo Gray', 9], ['r7', 'Gus Hale', 1]] as const) await scorer(id, name, g);
    const { extras } = await loadAwardsPage();
    expect(extras.race.map((r) => r.name)).toEqual(['Cy Dunn', 'Abe Cole', 'Zed Abel', 'Di Eden', 'Ed Fox']);
    expect(extras.race[0].share).toBe(1);
  });
  it('takes off goals from a Brabo match the owner has not watched, and puts them back once it is', async () => {
    await scorer('r1', 'Zed Abel', 12);
    await scorer('r2', 'Abe Cole', 11);
    await db.fbMatches.put(unseen('u1', 'r1', 3));
    let race = (await loadAwardsPage()).extras.race;
    expect(race.map((r) => [r.name, r.goals])).toEqual([['Abe Cole', 11], ['Zed Abel', 9]]);
    await db.fbMatches.update('u1', { watched: true });
    race = (await loadAwardsPage()).extras.race;
    expect(race.map((r) => [r.name, r.goals])).toEqual([['Zed Abel', 12], ['Abe Cole', 11]]);
  });
  it('counts Brabo\'s habit players as the Golden Boot does, in Brabo\'s colours', async () => {
    await scorer('r1', 'Zed Abel', 12);
    await scorer('habit:walk', 'Morning Walk', 20, { clubId: 'brabo', habitId: 'walk', clubs: [{ clubId: 'brabo', from: date }] });
    const race = (await loadAwardsPage()).extras.race;
    expect(race[0]).toMatchObject({ id: 'walk', name: 'Morning Walk', habit: true, club: 'bra' });
  });
  it('shows on the empty page too, and the loader gives no issues before the first', async () => {
    await scorer('r1', 'Zed Abel', 12);
    const page = await loadAwardsPage();
    expect(await loadWorldAwards()).toEqual([]);
    const out = text(html(<WdAwardsView issues={page.issues} extras={page.extras} />));
    expect(out).toContain('Zed Abel leads the goals with 12');
    expect(out).toContain('days to go');
  });
  it('reads fills for the page, and a name to link only when it is one person\'s', async () => {
    const p = await scorer('r1', 'Zed Abel', 12);
    await db.fbSave.update('save', { lastPlayed: date, master: { ...emptyMaster(), chapter: 1, fills: [{ ...fill('month:2030-02:goal', p.name), chapter: 1 }] } });
    const { extras } = await loadAwardsPage();
    expect(extras.fills).toHaveLength(1);
    expect(extras.people).toEqual([{ id: 'r1', name: 'Zed Abel' }]);
    expect(extras.clubOf.r1).toBe(club());
  });
});
