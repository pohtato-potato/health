import { expect, it } from 'vitest';
import { WORLD_PRESS } from '../../src/football/data/worldPress';
import { story } from '../../src/football/world/stories';
import { lineFor, nearnessOf, rank } from '../../src/football/world/storyteller';
import type { StoryFacts } from '../../src/football/world/types';

const date = '2030-03-10';
const names = (id: string) => ({ home: 'Northbridge', away: 'Fenwick', boss: 'Alex Vale' })[id] ?? id;
const make = (facts: StoryFacts, clubs: string[] = ['home'], people: string[] = []) =>
  story(date, facts, { weight: 50, subjects: { clubs, people, habits: [] } });
const result = (score: [number, number]) => ({ kind: 'result', matchId: 'm', home: 'home', away: 'away', score, upset: false } as const);
const ctx = { braboTier: 8, tierOf: { home: 1, away: 4 }, rivals: [], habitPeople: new Set(['former']) };

it('a former player outranks a top-division story of equal weight', () => {
  const top = make(result([2, 1]));
  const former = make({ kind: 'goals', clubId: 'away', personId: 'former', matchId: 'm2', count: 3 }, ['away'], ['former']);
  expect(nearnessOf(former, ctx)).toBe('former');
  expect(rank([top, former], ctx, [])).toEqual([former, top]);
  expect(rank([top, former], ctx, [{ id: 'previous', date: '2030-03-09', kind: 'goals', subjects: ['former'] }])).toEqual([top, former]);
});

it('each result line fits its win, draw or loss facts', () => {
  const lines = WORLD_PRESS.filter((line) => line.kind === 'result');
  const cases = [
    { facts: result([2, 1]), winner: 'Northbridge', loser: 'Fenwick', score: '2–1' },
    { facts: result([3, 0]), winner: 'Northbridge', loser: 'Fenwick', score: '3–0' },
    { facts: { ...result([3, 0]), upset: true }, winner: 'Northbridge', loser: 'Fenwick', score: '3–0' },
    { facts: result([2, 2]), score: '2–2' },
    { facts: result([1, 2]), winner: 'Fenwick', loser: 'Northbridge', score: '1–2' },
    { facts: result([0, 3]), winner: 'Fenwick', loser: 'Northbridge', score: '0–3' },
    { facts: { ...result([0, 3]), upset: true }, winner: 'Fenwick', loser: 'Northbridge', score: '0–3' },
  ];
  for (const line of lines) {
    let ran = false;
    for (const { facts, winner, loser, score } of cases) {
      const used = lines.filter((other) => other !== line).map(({ id }) => ({ id, date }));
      const out = lineFor(make(facts), used, names);
      expect(line.tone).toBe('straight');
      expect(out.text).toContain(score);
      if (out.lineId) {
        ran = true;
        expect(out.lineId).toBe(line.id);
        if (winner) expect(out.text.indexOf(winner)).toBeLessThan(out.text.indexOf(loser));
        else expect(out.text).toMatch(/draw|drew|level|apiece/i);
      } else {
        expect(out.text).toBe(`Northbridge ${score} Fenwick.`);
      }
    }
    expect(ran, line.id).toBe(true);
  }
});

it('uses the plain fact when all lines were used in the last 30 days', () => {
  const s = make(result([2, 1]));
  const first = lineFor(s, [], names);
  expect(first.lineId).toBeDefined();
  expect(lineFor(s, [{ id: first.lineId!, date: '2030-02-09' }], names).lineId).not.toBe(first.lineId);
  expect(lineFor(s, [{ id: first.lineId!, date: '2030-02-08' }], names)).toEqual(first);
  const used = WORLD_PRESS.map(({ id }) => ({ id, date }));
  expect(lineFor(s, used, names)).toEqual({ text: 'Northbridge 2–1 Fenwick.' });
});

it('no contradictions', () => {
  const sacking = make({ kind: 'sacking', clubId: 'home', managerId: 'boss' });
  expect(lineFor(sacking, [], names).text).toMatch(/Alex Vale.*(?:sacked|dismissed)|(?:sack|dismiss).*Alex Vale/i);
  const hiring = { ...make({ kind: 'hiring', clubId: 'home', managerId: 'boss' }), date: '2030-03-09' };
  const current = WORLD_PRESS.find((line) => line.kind === 'hiring' && line.needs.includes('currentManagerId'))!;
  const used = WORLD_PRESS.filter((line) => line !== current).map(({ id }) => ({ id, date: hiring.date }));
  expect(lineFor(hiring, used, names, { managerOf: () => 'boss' }).lineId).toBe(current.id);
  expect(lineFor(hiring, used, names, { managerOf: () => 'replacement' })).toEqual({ text: 'Northbridge appointed Alex Vale as manager.' });
});

it('tells storyline beats as sentences, never "habit: beat"', async () => {
  const { storyFact } = await import('../../src/football/world/storyteller');
  const n = (id: string) => (id === 'h1' ? 'Squats' : id);
  const say = (line: 'streak' | 'slump' | 'best' | 'pushing' | 'arrival', beat: string, k?: number) =>
    storyFact({ kind: 'storyline', habitId: 'h1', line, beat, n: k }, n);
  expect(say('pushing', 'closing')).toBe('Squats is closing in on a place in the side.');
  expect(say('pushing', 'took')).toBe('Squats has won a place in the side.');
  expect(say('streak', 'milestone', 10)).toBe('Squats has trained 10 days in a row.');
  expect(say('streak', 'ended', 12)).toContain('A rest, then go again.');
  expect(say('slump', 'open')).toContain('way back');
  for (const line of ['streak', 'slump', 'best', 'pushing', 'arrival'] as const)
    for (const beat of ['open', 'milestone', 'ended', 'back', 'closing', 'took', 'settled'])
      expect(say(line, beat)).not.toMatch(/: \w+\.$/);
});
