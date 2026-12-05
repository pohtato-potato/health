import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { WINDOW_1, WINDOW_2 } from '../../src/football/calendar';
import { kickOff, saveWorld } from '../../src/football/store/play';
import * as market from '../../src/football/world/market';
import { personFromSnapshot, xiOf } from '../../src/football/world/people';
import { seasonTurn } from '../../src/football/world/time';
import type { Person, Position, Story } from '../../src/football/world/types';
import { worldWithPeople } from './fixture3a';

const date = '2026-12-06';
const { managerCheck, windowDay } = market;
const positions: Position[] = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW', 'GK', 'DF', 'MF', 'FW'];

afterEach(() => vi.restoreAllMocks());

function marketFixture() {
  const people = new Map<string, Person>();
  const clubs = Array.from({ length: 48 }, (_, i) => ({
    id: `vellor-${i}`, tier: 1 + Math.floor(i / 12), rating: 100 - 5 * Math.floor(i / 12) - i % 4,
    place: 1 + (i * 5) % 12,
  }));
  for (const c of clubs) {
    positions.forEach((position, i) => {
      const id = `${c.id}:${i}`;
      people.set(id, personFromSnapshot({
        name: `Vellin Dorn ${id}`, born: '2005-01-01', nation: 'EN', position, rating: c.rating - i % 3, potential: c.rating + 5,
      }, id, i < 11 ? 'player' : 'youth', c.id, date));
    });
  }
  return { people, clubs };
}

function playWindow({ people, clubs }: ReturnType<typeof marketFixture>, window = WINDOW_1): Story[][] {
  return window.map((day) => windowDay(people, clubs, {
    season: 2, day, deadline: day === window.at(-1), seed: 42, date: `2026-12-${String(6 + day).padStart(2, '0')}`,
  }));
}

describe('world transfer windows', () => {
  it('makes 15–30 moves in each window, spread across its three days', () => {
    const fixture = marketFixture();
    for (const window of [WINDOW_1, WINDOW_2]) {
      const days = playWindow(fixture, window);
      expect(days).toHaveLength(3);
      expect(days.every((day) => day.length > 0)).toBe(true);
      expect(days.flat().length).toBeGreaterThanOrEqual(15);
      expect(days.flat().length).toBeLessThanOrEqual(30);
    }
  });

  it('keeps eleven available at every club', () => {
    const fixture = marketFixture();
    playWindow(fixture);
    for (const club of fixture.clubs) {
      const xi = xiOf(fixture.people.values(), club.id);
      expect(xi).toHaveLength(11);
      expect(xi.some((p) => p.position === 'GK')).toBe(true);
    }
  });

  it('keeps one open club stint per person, or none after leaving abroad', () => {
    const fixture = marketFixture();
    const initial = new Set(fixture.people.keys());
    playWindow(fixture);
    expect([...fixture.people.values()].some((p) => p.clubId === null && initial.has(p.id))).toBe(true);
    expect([...fixture.people.values()].some((p) => p.clubId !== null && p.invented && !initial.has(p.id))).toBe(true);
    for (const p of fixture.people.values()) {
      expect(p.clubs.filter((c) => !c.to).map((c) => c.clubId)).toEqual(p.clubId ? [p.clubId] : []);
    }
  });

  it('keeps departed players out of subsequent season turns', () => {
    const fixture = marketFixture();
    playWindow(fixture);
    const departed = [...fixture.people.values()].find((p) => p.clubId === null)!;
    departed.born = '1980-01-01';
    const before = structuredClone(departed);
    const stories = seasonTurn(fixture.people, {
      season: 3, seasonsSinceSeed: 1, seedDate: date, seed: 12, names: () => 'Tavin Brindle',
    });
    expect(fixture.people.get(departed.id)).toEqual(before);
    expect(stories.some((s) => s.subjects.people.includes(departed.id))).toBe(false);
  });

  it('marks all deadline moves and only deadline moves', () => {
    const [opening, middle, deadline] = playWindow(marketFixture());
    expect(deadline.length).toBeGreaterThan(0);
    expect(deadline.every((s) => s.kind === 'deadline' && 'deadline' in s.facts && s.facts.deadline)).toBe(true);
    expect([...opening, ...middle].every((s) => s.kind === 'transfer' && 'deadline' in s.facts && !s.facts.deadline)).toBe(true);
  });

  it('never moves Brabo players, habit-linked people, or players out on loan', () => {
    const fixture = marketFixture();
    const protectedPeople = [...fixture.people.values()].filter((p) => p.position === 'FW');
    for (const [i, p] of protectedPeople.entries()) {
      if (i % 4 === 0) p.habitId = `habit-${i}`;
      if (i % 4 === 1) p.onLoanAt = 'bra';
      if (i % 4 >= 2) {
        p.clubId = p.clubs[0].clubId = i % 4 === 2 ? 'brabo' : 'bra';
        p.habitId = `habit-${i}`;
      }
    }
    fixture.clubs.push({ id: 'brabo', tier: 1, rating: 110, place: 12 }, { id: 'bra', tier: 1, rating: 110, place: 13 });
    const before = structuredClone(protectedPeople);
    playWindow(fixture);
    expect(before.map((p) => fixture.people.get(p.id))).toEqual(before);
  });
});

describe('world managers', () => {
  it('sacks an underperforming manager within the season on a fixed seed and hires from the free pool', async () => {
    const { people } = await worldWithPeople(date);
    const club = 'ars';
    const stories: Story[] = [];
    for (let matchday = 8; matchday <= 22; matchday++) {
      const next = managerCheck(people, [{ id: club, played: matchday, place: 7, expected: 2, lostRun: 0, spoils: 'brabo-result' }], {
        season: 2, matchday, seed: 67, date,
      });
      stories.push(...next);
      if (next.some((s) => s.kind === 'sacking')) break;
    }
    expect(stories.map((s) => s.facts)).toContainEqual(expect.objectContaining({
      kind: 'sacking', clubId: club, managerId: 'm:ars',
    }));
    expect(stories.map((s) => s.facts)).toContainEqual(expect.objectContaining({
      kind: 'hiring', clubId: club, managerId: expect.stringMatching(/^f:/),
    }));
    expect(people.get('m:ars')).toMatchObject({ kind: 'free', clubId: null, clubs: [{ clubId: club, to: date }] });
    expect(stories.filter((s) => s.kind === 'sacking' || s.kind === 'hiring').map((s) => s.spoils))
      .toEqual(['brabo-result', 'brabo-result']);
  });

  it('risks a manager after five straight defeats and keeps sacked managers out until next season', async () => {
    const { people } = await worldWithPeople(date);
    for (const [id, p] of people) if (p.kind === 'free') people.delete(id);
    const club = 'ars';
    for (let matchday = 5; matchday <= 22; matchday++) {
      const stories = managerCheck(people, [{ id: club, played: matchday, place: 2, expected: 2, lostRun: matchday, spoils: 'earlier-brabo-match' }], {
        season: 2, matchday, seed: 99, date,
      });
      expect(stories.some((s) => s.kind === 'hiring')).toBe(false);
    }
    expect(people.get('m:ars')?.kind).toBe('free');
    const next = managerCheck(people, [{ id: club, played: 1, place: 2, expected: 2, lostRun: 0 }], {
      season: 3, matchday: 1, seed: 99, date,
    });
    expect(next).toContainEqual(expect.objectContaining({ spoils: 'earlier-brabo-match', facts: expect.objectContaining({ kind: 'hiring', managerId: 'm:ars' }) }));
  });
});

it('runs the market on active window days and checks managers after the league results', async () => {
  const w = await worldWithPeople(date);
  w.save.switch3a = { ...w.save.switch3a!, on: addDays(date, 1) };
  expect(await saveWorld(w, w.save, () => true)).toBe(true);
  const window = vi.spyOn(market, 'windowDay');
  const managers = vi.spyOn(market, 'managerCheck');
  for (let offset = 0; offset <= 3; offset++) await kickOff(addDays(date, offset));
  expect(window.mock.calls.map(([, , opts]) => [opts.day, opts.deadline])).toEqual([[2, false], [3, true]]);
  expect(managers.mock.calls.map(([, , opts]) => opts.matchday)).toEqual([2, 3, 4]);
  const [, table] = managers.mock.calls[0];
  const topRated = [...w.clubs.values()].filter((c) => c.tier === 1)
    .sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id))[0];
  expect(table).toContainEqual(expect.objectContaining({ id: topRated.id, expected: 1, played: 2 }));
  expect((await db.fbSeasons.get(w.season.id))?.worldWindow?.start).toBe(1);
});
