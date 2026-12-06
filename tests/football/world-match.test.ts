import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { peopleSnapshot, samplePeople } from '../../src/football/data/people';
import { WORLD } from '../../src/football/data/world';
import * as otherMatches from '../../src/football/otherMatches';
import { hashSeed, rng } from '../../src/football/rng';
import { foldNight, kickOff, saveWorld } from '../../src/football/store/play';
import { applyMatch, markOf, worldMatch } from '../../src/football/world/match';
import { seedPeople, xiOf } from '../../src/football/world/people';
import { bandExpected, xiStrength } from '../../src/football/world/strength';
import { sampleSnapshot, worldWithPeople } from './fixture3a';

const date = '2026-12-06';
const snapshot = sampleSnapshot();
const [home, away] = Object.keys(snapshot.clubs);

function fixture() {
  const people = new Map(seedPeople(snapshot, date).map((p) => [p.id, p]));
  const xiH = xiOf(people.values(), home);
  const xiA = xiOf(people.values(), away);
  const makeMatch = (id: string, homeXI = xiH, awayXI = xiA) => worldMatch({
    id, season: 1, day: 1, comp: 'league', home, away, score: [2, 1],
    xiH: homeXI, xiA: awayXI, seed: hashSeed('world', id),
  });
  return { people, xiH, xiA, makeMatch };
}

describe('world matches', () => {
  it('uses the division midpoint and caps the strength adjustment', () => {
    const { xiH } = fixture();
    const [lo, hi] = WORLD.bands[3];
    expect(bandExpected(3)).toBe((lo + hi) / 2);
    expect(xiStrength(90, 80, xiH.map((p) => ({ ...p, rating: 100 })))).toBe(96);
    expect(xiStrength(90, 80, xiH.map((p) => ({ ...p, rating: 60 })))).toBe(84);
    expect(xiStrength(90, 80, xiH.map((p) => ({ ...p, rating: 83 })))).toBe(93);
    expect(xiStrength(90, 80, [])).toBe(90);
  });

  it('draws repeatable scorers and cards at the expected rates', () => {
    const { people, makeMatch } = fixture();
    expect(makeMatch('same')).toEqual(makeMatch('same'));
    let yellows = 0;
    let reds = 0;
    let ownGoals = 0;
    for (let i = 0; i < 1000; i++) {
      const m = makeMatch(String(i));
      yellows += m.cards.filter((c) => !c.red).length;
      reds += m.cards.filter((c) => c.red).length;
      ownGoals += m.scorers.filter((s) => s.own).length;
      expect(m.scorers).toHaveLength(3);
      expect(m.scorers.filter((s) => (people.get(s.personId)?.clubId === home) !== Boolean(s.own))).toHaveLength(2);
      expect(m.scorers.every((s) => people.get(s.personId)?.position !== 'GK')).toBe(true);
      expect([...m.scorers, ...m.cards].every(({ minute }) => minute >= 1 && minute <= 95)).toBe(true);
    }
    expect(yellows / 1000).toBeGreaterThanOrEqual(1.8);
    expect(yellows / 1000).toBeLessThanOrEqual(2.2);
    expect(reds / 1000).toBeGreaterThanOrEqual(0.06);
    expect(reds / 1000).toBeLessThanOrEqual(0.10);
    expect(Math.abs(ownGoals / 3000 - 1 / 30)).toBeLessThan(0.01);
  });

  it('banned player sits out', () => {
    const { people, xiH, xiA, makeMatch } = fixture();
    const player = xiH.find((p) => p.position === 'FW')!;
    const m = makeMatch('red');
    m.scorers = [{ personId: player.id, minute: 40 }, { personId: player.id, minute: 52, own: true }];
    m.cards = [{ personId: player.id, minute: 60, red: true }];
    player.form = [1, 2, 3, 4, 5];
    applyMatch(people, m, xiH, xiA);
    expect(player.season).toMatchObject({ goals: 1, yellows: 0, reds: 1, apps: 1 });
    expect(player.total).toEqual({ goals: 1, apps: 1 });
    const mark = markOf(player.rating, 1, 1, 'W');
    expect(mark).toBeGreaterThanOrEqual(1);
    expect(mark).toBeLessThanOrEqual(10);
    expect(mark * 10).toBeCloseTo(Math.round(mark * 10));
    expect(player.form).toEqual([2, 3, 4, 5, mark]);
    expect(player.banned).toBe(1);

    const next = xiOf(people.values(), home);
    expect(next).toHaveLength(11);
    expect(next).not.toContain(player);
    const other = makeMatch('unrelated');
    applyMatch(people, { ...other, home: 'elsewhere', scorers: [], cards: [] }, [], xiA);
    expect(player.banned).toBe(1);
    applyMatch(people, makeMatch('next', next), next, xiA);
    expect(player.season.apps).toBe(1);
    expect(xiOf(people.values(), home)).toContain(player);
  });

  it('fields eleven with a youth keeper or a stand-in when the senior keeper is banned', () => {
    const { people, xiH } = fixture();
    const senior = xiH.find((p) => p.position === 'GK')!;
    senior.banned = 1;
    const youth = [...people.values()].find((p) => p.clubId === home && p.kind === 'youth')!;
    youth.position = 'GK';
    const withYouth = xiOf(people.values(), home);
    expect(withYouth).toHaveLength(11);
    expect(withYouth).toContain(youth);
    expect(withYouth).not.toContain(senior);
    for (const p of people.values()) if (p.clubId === home && p.position === 'GK') p.banned = 1;
    const withStandIn = xiOf(people.values(), home);
    expect(withStandIn).toHaveLength(11);
    const keeper = withStandIn.find((p) => p.position === 'GK')!;
    expect(keeper).toMatchObject({ standInKeeper: true });
    expect(people.get(keeper.id)?.position).not.toBe('GK');
    expect(new Set(withStandIn.map((p) => p.id)).size).toBe(11);
  });

  it('records the season day and score from the switch onward', async () => {
    const w = await worldWithPeople(date);
    const switched = addDays(date, 1);
    w.save.switch3a = { on: switched };
    await saveWorld(w, w.save, () => true);
    await kickOff(date);
    expect(await db.fbWorldMatches.count()).toBe(0);
    const first = (await db.fbSeasons.get(w.season.id))!;
    for (const { home, away, score } of Object.values(first.results).flat()) {
      expect(score).toEqual(otherMatches.simResult(w.clubs.get(home)!, w.clubs.get(away)!, rng(hashSeed(date, home, away))));
    }

    await kickOff(switched);
    const matches = await db.fbWorldMatches.toArray();
    const after = (await db.fbSeasons.get(w.season.id))!;
    const league = matches.filter((m) => m.comp === 'league');
    expect(league).toHaveLength(47);
    for (const { id, season, day, home, away, score } of league) {
      expect(id).toContain(switched);
      expect(season).toBe(w.season.id);
      expect(day).toBe(2);
      expect(after.results[after.tierOf[home]]).toContainEqual({ home, away, score });
    }
    expect((await db.fbPeople.toArray()).some((p) => p.total.apps > 0)).toBe(true);
    await kickOff(switched);
    expect(await db.fbWorldMatches.toArray()).toEqual(matches);
  });

  it('writes big results and eight-point upsets, plus hat-tricks and career milestones', async () => {
    const w = await worldWithPeople(date);
    const result = vi.spyOn(otherMatches, 'simResult').mockReturnValue([8, 4]);
    try {
      const firstScorers = new Set([home, away].map((id) => xiOf(w.people.values(), id).find((p) => p.position === 'FW')?.id));
      for (const p of w.people.values()) {
        p.total.goals = 49;
        if (p.position && !firstScorers.has(p.id)) p.rating = 0;
      }
      foldNight(w, date, false);
      const big = w.stories.find((s) => s.facts.kind === 'result');
      expect(big).toMatchObject({ spoils: null, facts: { score: [8, 4] } });
      expect(w.stories.some((s) => s.facts.kind === 'goals' && s.facts.milestone === 50)).toBe(true);
      expect(w.stories.some((s) => s.facts.kind === 'goals' && s.facts.count >= 3)).toBe(true);
      const next = addDays(date, 1);
      for (const p of w.people.values()) p.total.goals = 99;
      const seededGame = Object.values(w.season.fixtures).flatMap((rounds) => rounds[1])
        .find(([h, a]) => [h, a].includes(home) && ![h, a].includes('bra'))!;
      const seedHome = seededGame[0] === home;
      w.clubs.get(seededGame[0])!.rating = seedHome ? 20 : 28;
      w.clubs.get(seededGame[1])!.rating = seedHome ? 28 : 20;
      result.mockReturnValue(seedHome ? [1, 0] : [0, 1]);
      foldNight(w, next, false);
      expect(w.stories.some((s) => s.date === next && s.facts.kind === 'result' && s.facts.upset)).toBe(true);
      expect(w.stories.some((s) => s.date === next && s.facts.kind === 'goals' && s.facts.milestone === 100)).toBe(true);
    } finally {
      result.mockRestore();
    }
  });

  it.skipIf(peopleSnapshot === samplePeople)('folds all divisions and a cup round in under 200 ms with the real squads', async () => {
    const w = await worldWithPeople(date, peopleSnapshot);
    expect(w.people.size).toBeGreaterThan(1900);
    foldNight(w, date, false);
    foldNight(w, addDays(date, 1), false);

    const from = w.worldMatches.length;
    const start = performance.now();
    foldNight(w, addDays(date, 2), false);
    const elapsed = performance.now() - start;

    const matches = w.worldMatches.slice(from);
    const league = matches.filter((m) => m.comp === 'league');
    expect(league).toHaveLength(47);
    expect(new Set(league.map((m) => w.season.tierOf[m.home])).size).toBe(8);
    expect(matches.some((m) => m.comp === 'bigcup')).toBe(true);
    expect(elapsed).toBeLessThan(200);
  });
});
