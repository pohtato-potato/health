import { describe, expect, it } from 'vitest';
import { shirtNumbers } from '../../src/football/look/numbers';
import { shirtNumberOf, squadNumbers, wholeIn } from '../../src/football/look/clubPageNumbers';
import { linesOf, starOf, lastThree } from '../../src/football/look/clubPageLook';
import { managerQuote } from '../../src/football/look/clubPageQuote';
import { quoteFor, situationOf } from '../../src/football/look/quotes';
import type { Person } from '../../src/football/world/types';

const p = (id: string, position: Person['position'], rating: number, goals = 0, over: Partial<Person> = {}): Person => ({
  id, kind: 'player', clubId: 'ars', name: `Name ${id}`, born: '2000-01-01', nation: 'EN', position, rating, potential: rating, form: [],
  season: { goals, yellows: 0, reds: 0, apps: 0 }, total: { goals: 0, apps: 0 }, clubs: [], retired: null, ...over,
});

describe('shirt numbers for a club page', () => {
  const people = [p('p:a:10', 'FW', 70), p('p:a:2', 'GK', 60), p('p:a:3', 'DF', 65), p('old', 'MF', 50, 0, { retired: 1 }), p('m', 'MF', 50, 0, { kind: 'manager' })];
  it('numbers the same people the person page numbers: players and youth, not retired, no manager', () => {
    const n = squadNumbers(people);
    expect([...n.keys()].sort()).toEqual(['p:a:10', 'p:a:2', 'p:a:3']);
    expect(n).toEqual(shirtNumbers(people.filter((x) => x.id.startsWith('p:'))));
    expect(n.get('p:a:2')).toBe(1);
  });
  it('a storymaster number wins when it is 1 to 99', () => {
    const n = squadNumbers(people);
    const save = { lastPlayed: '2030-03-10', master: { fills: [{ field: 'number', subject: 'Name p:a:3', value: '9', on: '2030-03-01', chapter: 1 }] } } as never;
    expect(shirtNumberOf(save, people[2], n)).toBe(9);
    expect(shirtNumberOf(undefined, people[2], n)).toBe(n.get('p:a:3'));
  });
  it('wholeIn takes whole numbers in range only', () => {
    expect(wholeIn('12', 1, 99)).toBe(12);
    expect(wholeIn('0', 1, 99)).toBeUndefined();
    expect(wholeIn('1.5', 1, 99)).toBeUndefined();
    expect(wholeIn(undefined, 1, 99)).toBeUndefined();
  });
});

describe('the squad by line and the star', () => {
  const squad = [p('g', 'GK', 70), p('d1', 'DF', 75), p('d2', 'DF', 80), p('m1', 'MF', 82, 4), p('f1', 'FW', 82, 4), p('f2', 'FW', 60), p('x', undefined, 55)];
  it('lists Attack, Midfield, Defence, Goal, best first, and leaves out empty lines', () => {
    const lines = linesOf(squad);
    expect(lines.map((l) => l.title)).toEqual(['Attack', 'Midfield', 'Defence', 'Goal']);
    expect(lines[1].people.map((x) => x.id)).toEqual(['m1', 'x']);
    expect(lines[2].people.map((x) => x.id)).toEqual(['d2', 'd1']);
    expect(linesOf(squad.filter((x) => x.position === 'GK')).map((l) => l.title)).toEqual(['Goal']);
    expect(linesOf([])).toEqual([]);
  });
  it('the star is the highest rating, then goals, then name', () => {
    expect(starOf(squad)?.id).toBe('f1');
    expect(starOf([p('b', 'MF', 80, 1), p('a', 'MF', 80, 1)])?.id).toBe('a');
    expect(starOf([p('b', 'MF', 80, 1), p('a', 'MF', 80, 3)])?.id).toBe('a');
    expect(starOf([])).toBeUndefined();
  });
  it('the last three are the newest three', () => {
    expect(lastThree(['W', 'D', 'L', 'W', 'W'])).toEqual(['L', 'W', 'W']);
    expect(lastThree([])).toEqual([]);
  });
});

describe('a manager\'s quote is the one the manager page picks', () => {
  it('the storymaster\'s words first, else the bank by what the owner has watched', () => {
    const today = '2030-03-10';
    const base = { name: 'Ray Fox', clubId: 'ars', today, matches: [], watched: () => true, waitingClubs: [] as string[] };
    expect(managerQuote({ ...base, save: { lastPlayed: '2030-03-10', master: { fills: [{ field: 'quote', subject: 'Ray Fox', value: 'Said this.', on: '2030-03-01', chapter: 1 }] } } as never }))
      .toEqual({ text: 'Said this.', fromFill: true });
    expect(managerQuote({ ...base, save: undefined }).text).toBe(quoteFor('Ray Fox', situationOf([], false), today));
    expect(managerQuote({ ...base, save: undefined, waitingClubs: ['ars'] }).text).toBe(quoteFor('Ray Fox', 'soon', today));
    const unseen = [{ opp: 'ars', id: 'm', date: '2030-03-01', result: 'W' as const }];
    expect(managerQuote({ ...base, save: undefined, matches: unseen, watched: () => false }).text).toBe(quoteFor('Ray Fox', 'general', today));
    expect(managerQuote({ ...base, save: undefined, matches: unseen }).text).toBe(quoteFor('Ray Fox', 'lost', today));
  });
});
