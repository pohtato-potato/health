import { describe, expect, it } from 'vitest';
import {
  TIMELINE_MAX, countryName, fmtDM, formTiles, nameFit, recordSince, splitName, stintsOf, timelineOf, worldMatchDate,
} from '../../src/football/look/people';
import { story } from '../../src/football/world/stories';
import type { Story } from '../../src/football/world/types';

describe('countryName', () => {
  it('writes country names from the code', () => {
    expect(countryName('NL')).toBe('Netherlands');
    expect(countryName('nl')).toBe('Netherlands');
    expect(countryName('XK')).toBe('Kosovo');
  });
  it('knows the four home nations', () => {
    expect(countryName('EN')).toBe('England');
    expect(countryName('SC')).toBe('Scotland');
    expect(countryName('WA')).toBe('Wales');
    expect(countryName('NI')).toBe('Northern Ireland');
  });
  it('never throws: an unknown or empty code comes back as it is', () => {
    expect(countryName('ZZZZ')).toBe('ZZZZ');
    expect(countryName('')).toBe('');
  });
});

describe('splitName', () => {
  it('splits first names from the surname, keeping particles and hyphens with the surname', () => {
    expect(splitName('Martin Ødegaard')).toEqual({ first: 'Martin', last: 'Ødegaard' });
    expect(splitName('Virgil van Dijk')).toEqual({ first: 'Virgil', last: 'van Dijk' });
    expect(splitName('Rafael van der Vaart')).toEqual({ first: 'Rafael', last: 'van der Vaart' });
    expect(splitName('Trent Alexander-Arnold')).toEqual({ first: 'Trent', last: 'Alexander-Arnold' });
    expect(splitName('Juan Carlos Gómez')).toEqual({ first: 'Juan Carlos', last: 'Gómez' });
  });
  it('a single word or an empty name is all surname', () => {
    expect(splitName('Pelé')).toEqual({ last: 'Pelé' });
    expect(splitName('  ')).toEqual({ last: '' });
    expect(splitName('  Ada   Frost ')).toEqual({ first: 'Ada', last: 'Frost' });
  });
});

describe('nameFit', () => {
  it('steps the size down for the longest unbroken piece of the surname', () => {
    expect(nameFit('Frost')).toBe(1);
    expect(nameFit('Ødegaard')).toBe(1);
    expect(nameFit('Hasselbaink')).toBe(3);
    expect(nameFit('Alexander-Arnold')).toBe(2);
    expect(nameFit('Wolfeschlegelsteinhausen')).toBe(4);
  });
});

describe('fmtDM', () => {
  it('writes day and month, and the year only when it is not this one', () => {
    expect(fmtDM('2026-12-06', 2026)).toBe('6 Dec');
    expect(fmtDM('2025-01-31', 2026)).toBe('31 Jan 2025');
  });
});

describe('formTiles', () => {
  it('shows however many marks there are, with their bands', () => {
    expect(formTiles([6.8, 9.6, 5.9])).toEqual([
      { mark: 6.8, text: '6.8', band: 'ok' }, { mark: 9.6, text: '9.6', band: 'gr' }, { mark: 5.9, text: '5.9', band: 'pr' },
    ]);
    expect(formTiles([])).toEqual([]);
  });
  it('shows the last five at most', () => {
    expect(formTiles([1, 2, 3, 4, 5, 6, 7]).map((t) => t.text)).toEqual(['3.0', '4.0', '5.0', '6.0', '7.0']);
  });
});

describe('stintsOf', () => {
  const seed = { on: '2030-01-10', date: '2030-01-05' };
  it('lists the newest first, with real dates', () => {
    const rows = stintsOf([
      { clubId: 'a', from: '2030-01-10', to: '2030-02-20' }, { clubId: 'b', from: '2030-02-20' },
    ], seed, '2030-03-10');
    expect(rows.map((r) => r.clubId)).toEqual(['b', 'a']);
    expect(rows[0].label).toBe('from 20 Feb');
  });
  it('a first stint from the seed reads "until" if it ended, or "from before" if it did not', () => {
    const ended = stintsOf([{ clubId: 'a', from: '2030-01-10', to: '2030-02-20' }], seed, '2030-03-10');
    expect(ended[0].label).toBe('until 20 Feb');
    expect(ended[0].seeded).toBe(true);
    const current = stintsOf([{ clubId: 'a', from: '2030-01-10' }], seed, '2030-03-10');
    expect(current[0].label).toBe('from before 5 Jan');
  });
  it('a later stint is never seeded, and an ended one gives both dates', () => {
    const rows = stintsOf([{ clubId: 'a', from: '2030-01-10' }, { clubId: 'b', from: '2030-02-01', to: '2030-02-15' }], seed, '2030-03-10');
    expect(rows[0]).toMatchObject({ clubId: 'b', seeded: false, label: '1 Feb to 15 Feb' });
  });
  it('without a seed nothing is seeded', () => {
    expect(stintsOf([{ clubId: 'a', from: '2030-01-10' }], undefined, '2030-03-10')[0]).toMatchObject({ seeded: false, label: 'from 10 Jan' });
  });
  it('gives each stint a share of the longest, between 0 and 1', () => {
    const rows = stintsOf([{ clubId: 'a', from: '2030-01-10', to: '2030-01-20' }, { clubId: 'b', from: '2030-01-20', to: '2030-03-10' }], undefined, '2030-03-10');
    expect(rows.find((r) => r.clubId === 'b')!.share).toBe(1);
    const a = rows.find((r) => r.clubId === 'a')!.share;
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(0.5);
  });
  it('no clubs gives no rows', () => expect(stintsOf([], seed, '2030-03-10')).toEqual([]));
});

describe('worldMatchDate', () => {
  it('reads the date in a world match id', () => {
    expect(worldMatchDate('3:2030-02-14:league:a:b:0')).toBe('2030-02-14');
    expect(worldMatchDate('nonsense')).toBeUndefined();
  });
});

describe('recordSince', () => {
  const w = (date: string, home: string, away: string, score: [number, number], comp = 'league') => ({ id: `3:${date}:${comp}:${home}:${away}:0`, home, away, score, comp });
  const all = () => true;
  it('counts the club\'s league results from the date on, home and away', () => {
    const world = [
      w('2030-02-01', 'x', 'y', [2, 0]), // before: not his
      w('2030-02-10', 'x', 'y', [2, 0]), // win
      w('2030-02-17', 'y', 'x', [1, 1]), // draw
      w('2030-02-24', 'z', 'x', [3, 0]), // loss
      w('2030-03-02', 'x', 'q', [0, 4], 'bigcup'), // not the league
      w('2030-03-03', 'y', 'z', [5, 0]), // not his club
    ];
    expect(recordSince({ clubId: 'x', since: '2030-02-10', world, own: [], seen: all })).toEqual({ w: 1, d: 1, l: 1 });
  });
  it('adds Brabo\'s watched league matches against him, from his side', () => {
    const own = [
      { id: 'm1', date: '2030-02-12', comp: 'league', opp: 'x', result: 'L' as const },
      { id: 'm2', date: '2030-02-19', comp: 'league', opp: 'x', result: 'D' as const },
      { id: 'm3', date: '2030-02-26', comp: 'league', opp: 'x', result: 'W' as const },
      { id: 'm4', date: '2030-02-27', comp: 'league', opp: 'other', result: 'W' as const },
      { id: 'm5', date: '2030-02-28', comp: 'bigcup', opp: 'x', result: 'W' as const },
    ];
    expect(recordSince({ clubId: 'x', since: '2030-02-10', world: [], own, seen: all })).toEqual({ w: 1, d: 1, l: 1 });
  });
  it('never counts a Brabo match that has not been watched', () => {
    const own = [{ id: 'm1', date: '2030-02-12', comp: 'league', opp: 'x', result: 'L' as const }, { id: 'm2', date: '2030-02-19', comp: 'league', opp: 'x', result: 'L' as const }];
    expect(recordSince({ clubId: 'x', since: '2030-02-10', world: [], own, seen: (id) => id !== 'm2' })).toEqual({ w: 1, d: 0, l: 0 });
  });
});

describe('timelineOf', () => {
  const stint = [{ clubId: 'x', from: '2030-02-01', to: undefined as string | undefined }];
  const manager = { id: 'm:x', clubs: stint };
  const name = (id: string) => ({ x: 'Xtown', y: 'Ytown', 'm:x': 'Ada Frost', 'p:x:1': 'Bo Quill' })[id] ?? id;
  const subjects = (clubs: string[], people: string[] = []) => ({ clubs, people, habits: [] });
  const win = (date: string, weight = 50): Story => story(date, { kind: 'result', matchId: `m${date}`, home: 'x', away: 'y', score: [3, 0], upset: false }, { weight, subjects: subjects(['x', 'y']) });
  const loss = (date: string): Story => story(date, { kind: 'result', matchId: `l${date}`, home: 'x', away: 'y', score: [0, 4], upset: false }, { weight: 50, subjects: subjects(['x', 'y']) });
  const award = (date: string): Story => story(date, { kind: 'award', award: 'manager', place: 1, id: 'm:x', habit: false, season: 1 }, { weight: 60, subjects: subjects(['x'], ['m:x']) });
  const hired = (date: string): Story => story(date, { kind: 'hiring', managerId: 'm:x', clubId: 'x' }, { weight: 40, subjects: subjects(['x'], ['m:x']) });

  it('colours the kinds: awards gold, wins green, everything else blue', () => {
    const items = timelineOf([win('2030-02-10'), loss('2030-02-12'), award('2030-02-14'), hired('2030-02-01')], manager, name);
    const kind = (d: string) => items.find((i) => i.date === d)!.kind;
    expect(kind('2030-02-10')).toBe('win');
    expect(kind('2030-02-12')).toBe('event');
    expect(kind('2030-02-14')).toBe('gold');
    expect(kind('2030-02-01')).toBe('event');
  });
  it('a giant-killing by his club is green too', () => {
    const giant = story('2030-02-20', { kind: 'giant', matchId: 'g', winner: 'x', loser: 'y', gap: 30, score: [1, 0] }, { weight: 70, subjects: subjects(['x', 'y']) });
    expect(timelineOf([giant], manager, name)[0].kind).toBe('win');
  });
  it('uses the words the app writes for the fact, newest first', () => {
    const items = timelineOf([win('2030-02-10'), hired('2030-02-01')], manager, name);
    expect(items.map((i) => i.date)).toEqual(['2030-02-10', '2030-02-01']);
    expect(items[0].text).toBe('Xtown 3–0 Ytown.');
    expect(items[1].text).toBe('Xtown appointed Ada Frost as manager.');
  });
  it('only what happened inside his stints, at his club or to him', () => {
    const before = win('2030-01-20');
    const elsewhere = story('2030-02-10', { kind: 'result', matchId: 'e', home: 'y', away: 'q', score: [1, 0], upset: false }, { weight: 90, subjects: subjects(['y', 'q']) });
    const items = timelineOf([before, elsewhere, win('2030-02-10')], manager, name);
    expect(items).toHaveLength(1);
  });
  it('keeps a past stint\'s stories inside its dates', () => {
    const m = { id: 'm:x', clubs: [{ clubId: 'y', from: '2030-01-01', to: '2030-01-31' }, { clubId: 'x', from: '2030-02-01' }] };
    const yWin = story('2030-01-15', { kind: 'result', matchId: 'a', home: 'y', away: 'q', score: [2, 0], upset: false }, { weight: 50, subjects: subjects(['y', 'q']) });
    const yLate = story('2030-02-15', { kind: 'result', matchId: 'b', home: 'y', away: 'q', score: [2, 0], upset: false }, { weight: 50, subjects: subjects(['y', 'q']) });
    const items = timelineOf([yWin, yLate], m, name);
    expect(items.map((i) => i.date)).toEqual(['2030-01-15']);
  });
  it('at most eight, the heaviest', () => {
    const many = Array.from({ length: 12 }, (_, i) => win(`2030-02-${String(i + 2).padStart(2, '0')}`, 10 + i));
    const items = timelineOf(many, manager, name);
    expect(TIMELINE_MAX).toBe(8);
    expect(items).toHaveLength(8);
    expect(items.map((i) => i.date)).toEqual(['2030-02-13', '2030-02-12', '2030-02-11', '2030-02-10', '2030-02-09', '2030-02-08', '2030-02-07', '2030-02-06']);
  });
  it('no stories, no items', () => expect(timelineOf([], manager, name)).toEqual([]));
});
