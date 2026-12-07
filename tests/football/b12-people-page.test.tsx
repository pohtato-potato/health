import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { joinScore } from '../../src/football/look/score';
import { db } from '../../src/db/db';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { contrast, kitOf } from '../../src/football/look/colours';
import { fmtDM, nameFit, splitName } from '../../src/football/look/people';
import { QUOTE_BANK } from '../../src/football/look/quotes';
import { shirtNumbers } from '../../src/football/look/numbers';
import { emptyMaster, type Fill } from '../../src/football/master/state';
import { saveWorld, type World } from '../../src/football/store/play';
import type { StoredMatch } from '../../src/football/store/tables';
import { story } from '../../src/football/world/stories';
import type { Person } from '../../src/football/world/types';
import { loadWorldPerson, personTitle, WdPersonView } from '../../src/screens/football/world/WdPerson';
import { worldWithPeople } from './fixture3a';

const date = '2030-03-10';
let w: World;

const text = (out: string) => out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tiles = (out: string) => [...out.matchAll(/<div class="b12-pp-tile[^"]*"><b>([^<]*)<\/b><span>([^<]*)<\/span>/g)].map((m) => [m[2], m[1]]);
const page = async (id: string) => html(<WdPersonView data={(await loadWorldPerson(id))!} />);
const setFills = (...fills: Pick<Fill, 'field' | 'subject' | 'value' | 'detail'>[]) =>
  db.fbSave.update('save', { lastPlayed: date, master: { ...emptyMaster(), chapter: 1, fills: fills.map((f) => ({ ...f, on: '2030-03-01', chapter: 1 })) } });

const meeting = (oppId: string, id: string, extra: Partial<StoredMatch> = {}) => ({
  id, date, season: 1, day: 1, comp: 'league', home: 'bra', away: oppId, opp: oppId, braboHome: true, score: [0, 2], result: 'L',
  watched: false, ended: 'assistant', events: { chances: [] }, xi: [], credits: [], ...extra }) as unknown as StoredMatch;

async function playerAt(club: string, patch: Partial<Person> = {}): Promise<Person> {
  const base = [...w.people.values()].find((p) => p.kind === 'player' && p.clubId === club)!;
  const p = { ...base, id: 'pp-test', name: 'Vale Finch', position: 'FW' as const, rating: 83, born: '2002-05-01', nation: 'NL',
    season: { goals: 7, yellows: 0, reds: 0, apps: 9, marks: 54 }, total: { goals: 12, apps: 20 }, form: [7, 8], ...patch } as Person;
  await db.fbPeople.put(p);
  return p;
}
const otherClub = () => [...w.people.values()].find((p) => p.kind === 'player' && p.clubId && p.clubId !== 'bra' && p.clubId !== 'brabo')!.clubId!;

beforeEach(async () => {
  w = await worldWithPeople(date);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
});

describe('a player: four tiles of one size', () => {
  it('goals, played, average, and career goals when nothing fills assists', async () => {
    const p = await playerAt(otherClub());
    const out = await page(p.id);
    expect(tiles(out)).toEqual([['goals', '7'], ['played', '9'], ['average mark', '6.0'], ['career goals', '12']]);
    expect(out.match(/class="b12-pp-tile[ "]/g)).toHaveLength(4);
  });
  it('assists take the fourth tile when the storymaster has filled them', async () => {
    const p = await playerAt(otherClub());
    await setFills({ field: 'assists', subject: p.name, value: '4' });
    expect(tiles(await page(p.id)).at(-1)).toEqual(['assists', '4']);
    await setFills({ field: 'assists', subject: p.name, value: 'lots' });
    expect(tiles(await page(p.id)).at(-1)).toEqual(['career goals', '12']);
  });
  it('shows the rating out of 100 and his age and country in words', async () => {
    const p = await playerAt(otherClub());
    const out = text(await page(p.id));
    expect(out).toContain('83 out of 100');
    expect(out).toContain('Netherlands');
    expect(out).toContain('Forward');
  });
});

describe('a player: form', () => {
  it('shows however many marks there are, each with its band', async () => {
    const p = await playerAt(otherClub(), { form: [6.8, 9.6, 5.9] });
    const out = await page(p.id);
    expect(out.match(/class="b12-pp-mark b12-pp-(\w+)"/g)).toEqual(['class="b12-pp-mark b12-pp-ok"', 'class="b12-pp-mark b12-pp-gr"', 'class="b12-pp-mark b12-pp-pr"']);
    expect(out).toContain('9 and up');
  });
  it('says so when there are none', async () => {
    const p = await playerAt(otherClub(), { form: [] });
    const out = await page(p.id);
    expect(out).toContain('No matches yet.');
    expect(out).not.toContain('b12-pp-mark');
  });
});

describe('a player: what an unwatched Brabo match added', () => {
  const unseen = (opp: string) => meeting(opp, 'unseen', {
    credits: [{ i: 0, kind: 'opp-goal', player: 'pp-test', name: 'Vale Finch', line: '' }, { i: 1, kind: 'opp-goal', player: 'pp-test', name: 'Vale Finch', line: '' }] as never,
  });
  it('takes its goals off, and holds back played and average, until it is watched', async () => {
    const club = otherClub();
    const p = await playerAt(club);
    await db.fbMatches.put(unseen(club));
    const before = await page(p.id);
    expect(tiles(before)).toEqual([['goals', '5'], ['played', '–'], ['average mark', '–'], ['career goals', '10']]);
    expect(before).toContain('come back once you have watched');
    expect(text(before)).not.toContain('7 goals');
    await db.fbMatches.update('unseen', { watched: true });
    const after = await page(p.id);
    expect(tiles(after)).toEqual([['goals', '7'], ['played', '9'], ['average mark', '6.0'], ['career goals', '12']]);
    expect(after).not.toContain('come back once');
  });
  it('leaves form alone: a Brabo match never adds to it', async () => {
    const club = otherClub();
    const p = await playerAt(club, { form: [7, 8] });
    await db.fbMatches.put(unseen(club));
    expect((await page(p.id)).match(/class="b12-pp-mark/g)).toHaveLength(2);
  });
  it('a match against another club changes nothing for him', async () => {
    const club = otherClub();
    const p = await playerAt(club);
    const elsewhere = [...w.clubs.keys()].find((id) => id !== club && id !== 'bra')!;
    await db.fbMatches.put(meeting(elsewhere, 'other-unseen'));
    expect(tiles(await page(p.id))).toEqual([['goals', '7'], ['played', '9'], ['average mark', '6.0'], ['career goals', '12']]);
  });
  it('his season record leaves them out too', async () => {
    const club = otherClub();
    const p = await playerAt(club);
    await db.fbMatches.put(unseen(club));
    expect(text(await page(p.id))).toContain('5 goals');
  });
});

describe('a player: his shirt number', () => {
  it('is the fixed one from his position and id, and a storymaster number replaces it', async () => {
    const club = otherClub();
    const p = await playerAt(club);
    const squad = (await db.fbPeople.where('clubId').equals(club).toArray()).filter((x) => x.kind === 'player' || x.kind === 'youth');
    const num = shirtNumbers(squad).get(p.id)!;
    expect((await loadWorldPerson(p.id))!.number).toBe(num);
    expect(text(await page(p.id))).toContain(`shirt ${num}`);
    await setFills({ field: 'number', subject: p.name, value: '77' });
    expect((await loadWorldPerson(p.id))!.number).toBe(77);
    await setFills({ field: 'number', subject: p.name, value: '123' });
    expect((await loadWorldPerson(p.id))!.number).toBe(num);
  });
});

describe('a person\'s clubs', () => {
  it('lists them newest first with real dates, and the world\'s first stint as "from before"', async () => {
    const save = (await db.fbSave.get('save'))!;
    const club = otherClub();
    const other = [...w.clubs.keys()].find((id) => id !== club && id !== 'bra')!;
    const p = await playerAt(club, { clubs: [{ clubId: other, from: save.switch3a!.on, to: '2030-03-01' }, { clubId: club, from: '2030-03-01' }] });
    const data = (await loadWorldPerson(p.id))!;
    expect(data.stints.map((s) => s.clubId)).toEqual([club, other]);
    const year = Number(data.today.slice(0, 4));
    expect(data.stints[0].label).toBe(`from ${fmtDM('2030-03-01', year)}`);
    expect(data.stints[1].label).toBe(`until ${fmtDM('2030-03-01', year)}`);
    const current = await playerAt(club, { clubs: [{ clubId: club, from: save.switch3a!.on }] });
    expect((await loadWorldPerson(current.id))!.stints[0].label).toBe(`from before ${fmtDM(save.switch3a!.seedDate!, year)}`);
  });
  it('adds the storymaster\'s earlier clubs, with their years', async () => {
    const p = await playerAt(otherClub());
    await setFills({ field: 'past', subject: p.name, value: 'Riverside Rovers', detail: '2018 to 2021' });
    const out = text(await page(p.id));
    expect(out).toContain('Before that');
    expect(out).toContain('Riverside Rovers');
    expect(out).toContain('2018 to 2021');
  });
  it('a retired player with no club still has a page', async () => {
    const p = await playerAt(otherClub(), { retired: 1, clubId: null, clubs: [], form: [] });
    const out = text(await page(p.id));
    expect(out).toContain('Retired in season 1');
    expect(out).toContain('No clubs on record.');
    expect(out).toContain('No matches yet.');
  });
});

describe('the title of the route', () => {
  it('is "Manager" for a manager or a sacked person, and "Player" for the rest', () => {
    expect(personTitle({ kind: 'manager', sackedSeason: undefined })).toBe('Manager');
    expect(personTitle({ kind: 'free', sackedSeason: 2 })).toBe('Manager');
    expect(personTitle({ kind: 'player', sackedSeason: undefined })).toBe('Player');
    expect(personTitle(null)).toBe('Player');
  });
});

describe('a manager', () => {
  const managerOf = async (club: string) => (await db.fbPeople.where('clubId').equals(club).toArray()).find((p) => p.kind === 'manager')!;
  const dated = (day: string, home: string, away: string, score: [number, number], comp = 'league') =>
    ({ id: `1:${day}:${comp}:${home}:${away}:0`, season: 1, day: 3, comp, home, away, score, scorers: [], cards: [] });

  it('counts league wins, draws and losses at his club since he took over, from the dated results', async () => {
    const club = otherClub();
    const other = [...w.clubs.keys()].find((id) => id !== club && id !== 'bra')!;
    const m = await managerOf(club);
    await db.fbWorldMatches.bulkPut([
      dated('2030-03-08', club, other, [2, 0]), dated('2030-03-09', other, club, [1, 1]), dated('2030-03-10', other, club, [3, 0]),
      dated('2030-03-10', club, other, [9, 0], 'tiercup'), dated('2020-01-01', club, other, [5, 0]),
    ]);
    const out = await page(m.id);
    expect(tiles(out).slice(1)).toEqual([['won', '1'], ['drawn', '1'], ['lost', '1']]);
    expect(out).toContain('League record since');
  });
  it('never counts a Brabo match that has not been watched, nor lets it move the club\'s place', async () => {
    const club = otherClub();
    const m = await managerOf(club);
    const season = (await db.fbSeasons.get((await db.fbSave.get('save'))!.season))!;
    const tier = season.tierOf[club];
    const results = [...(season.results[tier] ?? []), { home: 'bra', away: club, score: [0, 5] as [number, number], matchId: 'unseen' }];
    const first = () => (m: Person) => m;
    void first;
    const placeBefore = tiles(await page(m.id))[0];
    await db.fbSeasons.update(season.id, { results: { ...season.results, [tier]: results } });
    await db.fbMatches.put(meeting(club, 'unseen', { score: [0, 5] }));
    const hidden = tiles(await page(m.id));
    expect(hidden[0]).toEqual(placeBefore);
    expect(hidden.slice(1)).toEqual([['won', '0'], ['drawn', '0'], ['lost', '0']]);
    await db.fbMatches.update('unseen', { watched: true });
    const shown = tiles(await page(m.id));
    expect(shown.slice(1)).toEqual([['won', '1'], ['drawn', '0'], ['lost', '0']]);
    expect(shown[0][1]).toBe('1st');
  });
  it('a manager without a club has no record', async () => {
    const m = await managerOf(otherClub());
    await db.fbPeople.put({ ...m, kind: 'free', clubId: null, sackedSeason: 1, clubs: [{ ...m.clubs[0], to: date }] });
    const out = await page(m.id);
    expect(out).toContain('No club at the moment, so no record.');
    expect(out).not.toContain('League record since');
    expect(out).toContain('Clubs');
  });
  it('divisions 1 to 5 get the whole page; the others the slab, record and clubs', async () => {
    const club = otherClub();
    const m = await managerOf(club);
    const season = (await db.fbSeasons.get((await db.fbSave.get('save'))!.season))!;
    await db.fbStories.put(story('2030-03-10', { kind: 'hiring', managerId: m.id, clubId: club }, { weight: 40, subjects: { clubs: [club], people: [m.id], habits: [] } }));
    await db.fbSeasons.update(season.id, { tierOf: { ...season.tierOf, [club]: 3 as never } });
    const top = await page(m.id);
    expect(top).toContain('What happened in his time');
    expect(top).toContain('b12-pp-q');
    await db.fbSeasons.update(season.id, { tierOf: { ...season.tierOf, [club]: 7 as never } });
    const low = await page(m.id);
    expect(low).not.toContain('What happened in his time');
    expect(low).not.toContain('b12-pp-q');
    expect(low).toContain('League record since');
    expect(low).toContain('Clubs');
  });
  it('a timeline of his time: kinds in their colours, with the key, and no story that spoils an unwatched match', async () => {
    const club = otherClub();
    const other = [...w.clubs.keys()].find((id) => id !== club && id !== 'bra')!;
    const m = await managerOf(club);
    const subjects = { clubs: [club, other], people: [] as string[], habits: [] as string[] };
    await db.fbStories.bulkPut([
      story('2030-03-11', { kind: 'result', matchId: 'r1', home: club, away: other, score: [3, 0], upset: false }, { weight: 50, subjects }),
      story('2030-03-12', { kind: 'award', award: 'manager', place: 1, id: m.id, habit: false, season: 1 }, { weight: 60, subjects: { clubs: [club], people: [m.id], habits: [] } }),
      story('2030-03-13', { kind: 'result', matchId: 'hid', home: club, away: 'bra', score: [6, 0], upset: true }, { weight: 99, spoils: 'unseen', subjects: { clubs: [club, 'bra'], people: [], habits: [] } }),
    ]);
    await db.fbMatches.put(meeting(club, 'unseen'));
    const season = (await db.fbSeasons.get((await db.fbSave.get('save'))!.season))!;
    await db.fbSeasons.update(season.id, { tierOf: { ...season.tierOf, [club]: 2 as never } });
    const out = await page(m.id);
    expect(out).toContain('b12-pp-tl-win');
    expect(out).toContain('b12-pp-tl-gold');
    expect(out).toContain('an award');
    expect(out).toContain('a win or a giant-killing');
    expect(out).not.toContain(joinScore(6, 0));
    await db.fbMatches.update('unseen', { watched: true });
    expect(await page(m.id)).toContain(joinScore(6, 0));
  });
  it('quotes him: the storymaster\'s words win, else a line from the bank, the same all day', async () => {
    const club = otherClub();
    const m = await managerOf(club);
    const season = (await db.fbSeasons.get((await db.fbSave.get('save'))!.season))!;
    await db.fbSeasons.update(season.id, { tierOf: { ...season.tierOf, [club]: 1 as never } });
    const a = (await loadWorldPerson(m.id))!.manager!.quote!;
    const b = (await loadWorldPerson(m.id))!.manager!.quote!;
    expect(a.text).toBe(b.text);
    expect(a.fromFill).toBe(false);
    expect(Object.values(QUOTE_BANK).flat()).toContain(a.text);
    await setFills({ field: 'quote', subject: m.name, value: 'We will see on Saturday.' });
    expect((await loadWorldPerson(m.id))!.manager!.quote).toEqual({ text: 'We will see on Saturday.', fromFill: true });
  });
  it('uses only watched meetings: a lost match nobody has watched is not "we beat them last time"', async () => {
    const club = otherClub();
    const m = await managerOf(club);
    const season = (await db.fbSeasons.get((await db.fbSave.get('save'))!.season))!;
    await db.fbSeasons.update(season.id, { tierOf: { ...season.tierOf, [club]: 1 as never } });
    await db.fbMatches.put(meeting(club, 'unseen', { result: 'L' }));
    const text1 = (await loadWorldPerson(m.id))!.manager!.quote!.text;
    for (const s of ['won', 'drawn', 'lost', 'never'] as const) expect(QUOTE_BANK[s]).not.toContain(text1);
    await db.fbMatches.update('unseen', { watched: true });
    expect(QUOTE_BANK.won).toContain((await loadWorldPerson(m.id))!.manager!.quote!.text);
  });
});

describe('long names and club colours', () => {
  it('a name of 25 letters, or double-barrelled, steps the slab down so it fits without cutting', async () => {
    const club = otherClub();
    for (const name of ['Alexander Wolfeschlegelsteinhausen', 'Trent Alexander-Arnold', 'Tomas Hasselbaink-Vandenberghe']) {
      const p = await playerAt(club, { name });
      const out = await page(p.id);
      const { last } = splitName(name);
      expect(out).toContain(`data-fit="${nameFit(last)}"`);
      expect(text(out)).toContain(name);
    }
    expect(nameFit('Wolfeschlegelsteinhausen')).toBe(4);
    const css = readFileSync('src/styles/fb-b12-people.css', 'utf8');
    expect(css).toMatch(/b12-pp-name\[data-fit="4"\]\s*\.b12-slab-n\s*\{\s*font-size:\s*30px/);
    expect(css).toContain('overflow-wrap: anywhere');
  });
  it('white text in the quote reads on its deepened club colour for every club', () => {
    // .b12-pp-q mixes 25% of the club colour into #17152a.
    const mix = (k: string) => '#' + [1, 3, 5].map((i) => Math.round(0.25 * parseInt(k.slice(i, i + 2), 16) + 0.75 * parseInt('17152a'.slice(i - 1, i + 1), 16)).toString(16).padStart(2, '0')).join('');
    for (const c of WORLD_CLUBS) expect(contrast('#ffffff', mix(kitOf(c.id).k)), c.id).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the page arrives once', () => {
  it('wraps its parts in the arrival and never keys the view by its data', () => {
    const src = readFileSync('src/screens/football/world/WdPerson.tsx', 'utf8');
    expect(src).toContain('<Arrive>');
    expect(src).not.toMatch(/<WdPersonView[^>]*key=/);
  });
});

describe('fb-b12-people.css', () => {
  const css = readFileSync('src/styles/fb-b12-people.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  it('every class is b12- prefixed', () => {
    const classes = new Set([...css.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((m) => m[1]).filter((c) => !/^\d/.test(c)));
    for (const c of classes) expect(c.startsWith('b12-'), c).toBe(true);
  });
  it('a rule on a figure sets the figure face', () => {
    for (const sel of ['.b12-pp-tile b', '.b12-pp-mark b', '.b12-pp-rate b', '.b12-aw-last', '.b12-aw-t', '.b12-aw-count b', '.b12-aw-race u b']) {
      const rule = css.match(new RegExp(`${sel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`));
      expect(rule?.[1], sel).toMatch(/font-family:\s*var\(--figure\)/);
    }
  });
  it('nothing is under 14 px', () => {
    for (const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) expect(Number(m[1]), m[0]).toBeGreaterThanOrEqual(14);
  });
  it('text on a club colour reads with the club\'s own text colour, and there are no side stripes', () => {
    for (const sel of ['.b12-pp-bar', '.b12-aw-b']) {
      const rule = css.match(new RegExp(`${sel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`))![1];
      expect(rule).toMatch(/background:\s*var\(--k/);
      expect(rule).toMatch(/color:\s*var\(--i/);
    }
    expect(css).not.toMatch(/border-(left|right)\s*:/);
    expect(css).not.toContain('prefers-reduced-motion');
  });
});
