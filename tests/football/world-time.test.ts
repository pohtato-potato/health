import { describe, expect, it } from 'vitest';
import { worldWithPeople } from './fixture3a';
import { inventedName } from '../../src/football/data/names';
import { hashSeed } from '../../src/football/rng';
import { xiOf } from '../../src/football/world/people';
import { ageAt, seasonTurn } from '../../src/football/world/time';

const seedDate = '2026-12-06';
const turnOptions = (season: number) => ({
  season, seasonsSinceSeed: season - 1, seedDate, seed: hashSeed('time test', String(season)), names: inventedName,
});

describe('world season turns', () => {
  it('adds a year every two seasons, using age on the snapshot date', async () => {
    const w = await worldWithPeople(seedDate);
    const player = w.people.get('p:ars:0')!;
    player.born = '2000-12-07';
    expect([0, 1, 2, 3, 4].map((n) => ageAt(player, n, seedDate))).toEqual([25, 25, 26, 26, 27]);
  });

  it('always retires a 39-year-old and records his career totals', async () => {
    const w = await worldWithPeople(seedDate);
    const player = w.people.get('p:ars:0')!;
    Object.assign(player, { born: '1987-12-06', invented: false, rating: 85, total: { apps: 50, goals: 5 } });
    const stories = seasonTurn(w.people, turnOptions(2));
    expect(w.people.get(player.id)?.retired).toBe(2);
    expect(stories.map((s) => s.facts)).toContainEqual({
      kind: 'retirement', personId: player.id, age: 39, apps: 50, goals: 5, star: true,
    });
  });

  it('never ages or retires a habit-linked person', async () => {
    const w = await worldWithPeople(seedDate);
    const player = w.people.get('p:ars:0')!;
    Object.assign(player, { born: '1987-12-06', habitId: 'habit-example', rating: 80 });
    seasonTurn(w.people, turnOptions(11));
    const after = w.people.get(player.id)!;
    expect(ageAt(after, 10, seedDate)).toBe(39);
    expect(after).toMatchObject({ retired: null, rating: 80 });
  });

  it('defers retirement until a season turn after the loan ends', async () => {
    const { people } = await worldWithPeople(seedDate);
    const player = people.get('p:ars:0')!;
    Object.assign(player, { born: '1987-12-06', onLoanAt: 'brabo' });
    const stories = seasonTurn(people, turnOptions(2));
    expect(player).toMatchObject({ retired: null, onLoanAt: 'brabo', clubId: 'ars' });
    expect(stories.some((s) => s.kind === 'retirement' && s.subjects.people.includes(player.id))).toBe(false);
    delete player.onLoanAt;
    seasonTurn(people, turnOptions(3));
    expect(player.retired).toBe(3);
  });

  it('club never below 11', async () => {
    const w = await worldWithPeople(seedDate);
    const clubs = [...new Set([...w.people.values()].flatMap((p) => p.clubId ? [p.clubId] : []))];
    for (const p of w.people.values()) {
      if (p.kind === 'player') p.born = '1991-01-01';
    }
    for (let season = 2; season <= 11; season++) {
      for (const club of clubs) xiOf(w.people.values(), club)[0].banned = 1;
      seasonTurn(w.people, turnOptions(season));
      for (const club of clubs) {
        const xi = xiOf(w.people.values(), club);
        expect(xi).toHaveLength(11);
        expect(xi.some((p) => p.position === 'GK')).toBe(true);
        expect(xi.every((p) => p.retired === null && !p.banned)).toBe(true);
      }
      for (const p of w.people.values()) delete p.banned;
    }
  });

  it('fills at the band floor with flagged 17-year-olds and never makes them stars', async () => {
    const w = await worldWithPeople(seedDate);
    for (const [id, p] of w.people) {
      if (p.kind === 'youth') w.people.delete(id);
    }
    w.people.get('p:ars:0')!.born = '1987-01-01';
    const options = { ...turnOptions(4), clubs: [{ id: 'ars', nation: 'EN', floor: 95 }] };
    const stories = seasonTurn(w.people, options);
    const debut = stories.find((s) => s.facts.kind === 'debut')!.facts;
    if (debut.kind !== 'debut') throw new Error('Expected debut');
    const replacement = w.people.get(debut.personId)!;
    expect(replacement).toMatchObject({ kind: 'player', invented: true, rating: 95, position: 'GK' });
    expect(ageAt(replacement, options.seasonsSinceSeed, seedDate)).toBe(17);
    expect(debut).not.toHaveProperty('star');
    replacement.born = '1987-01-01';
    const retirement = seasonTurn(w.people, { ...options, ...turnOptions(5) });
    expect(retirement.map((s) => s.facts)).toContainEqual(expect.objectContaining({
      kind: 'retirement', personId: replacement.id, star: false,
    }));
  });
});
