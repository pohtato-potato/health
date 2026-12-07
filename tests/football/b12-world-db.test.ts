import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { loadWorldClubs } from '../../src/football/look/worldClubs';
import { loadWorldFront } from '../../src/football/look/worldFront';
import { loadHighlights, loadTiles } from '../../src/football/look/worldRoundup';
import type { PrintedItem } from '../../src/football/world/desk';

const clear = () => Promise.all([db.fbWorldMatches, db.fbMatches, db.fbPeople, db.fbSave, db.fbSeasons, db.fbClubs, db.fbPlayers].map((t) => t.clear()));
beforeEach(clear);

const person = (id: string, name: string, clubId: string) => ({ id, name, clubs: [{ clubId, from: '2000-01-01' }] });
const world = (id: string, home: string, away: string, score: [number, number], scorers: { personId: string; minute: number; own?: boolean }[], comp = 'league') =>
  ({ id, season: 2, day: 10, comp, home, away, score, scorers, cards: [] });
const stored = (over: object) => ({ season: 2, day: 10, comp: 'league', home: 'bra', away: 'rbl', opp: 'rbl', braboHome: true, watched: true, score: [0, 0], events: { chances: [] }, credits: [], ...over });
const ref = (id: string, facts: PrintedItem['facts']): PrintedItem => ({ id, text: 't', group: 'results', facts });

describe('the tiles', () => {
  it('a world match gives its scorers on the side they counted for, an own goal for the other side', async () => {
    await db.fbPeople.bulkPut([person('p1', 'Vale', 'sev'), person('p2', 'Dean', 'rafc'), person('p3', 'Moss', 'sev')] as never);
    await db.fbWorldMatches.put(world('2:2030-03-10:league:sev:rafc:1', 'sev', 'rafc', [1, 2], [
      { personId: 'p1', minute: 12 }, { personId: 'p2', minute: 40 }, { personId: 'p3', minute: 60, own: true },
    ]) as never);
    const tiles = await loadTiles([ref('s1', { kind: 'result', matchId: '2:2030-03-10:league:sev:rafc:1', home: 'sev', away: 'rafc', score: [1, 2], upset: false })]);
    expect(tiles.s1).toMatchObject({ home: 'sev', away: 'rafc', score: [1, 2] });
    expect(tiles.s1.goals.map((g) => `${g.name} ${g.side} ${g.minute}${g.own ? ' own' : ''}`)).toEqual(['Vale 0 12', 'Dean 1 40', 'Moss 1 60 own']);
  });

  it('one of Brabo\'s matches gives its scorers from the credits, squad players and loaned-in real players linked to their own pages', async () => {
    await db.fbPlayers.put({ id: 'habit-1', name: 'Oak' } as never); // habit-2 has no row: his name stays plain
    await db.fbMatches.put(stored({
      id: 'bm1', score: [3, 1], events: { chances: [{ minute: 10 }, { minute: 20 }, { minute: 30 }, { minute: 55 }] },
      credits: [
        { i: 0, kind: 'goal', player: 'habit-1', name: 'Oak', unit: 'u', line: '' }, { i: 1, kind: 'goal', player: 'real:p:ars:2', name: 'Loan', unit: 'u', line: '' },
        { i: 2, kind: 'opp-goal', player: 'p:rbl:1', name: 'Foe', line: '' }, { i: 3, kind: 'save', player: 'habit-2', name: 'Keeper', unit: 'u', line: '' },
      ],
    }) as never);
    const tiles = await loadTiles([ref('g1', { kind: 'giant', matchId: 'bm1', winner: 'bra', loser: 'rbl', gap: 3, score: [3, 1] })]);
    expect(tiles.g1).toMatchObject({ home: 'bra', away: 'rbl', score: [3, 1] });
    expect(tiles.g1.goals.map((g) => [g.name, g.side, g.link])).toEqual([
      ['Oak', 0, { kind: 'habit', id: 'habit-1' }], ['Loan', 0, { kind: 'person', id: 'p:ars:2' }], ['Foe', 1, { kind: 'person', id: 'p:rbl:1' }],
    ]);
  });

  it('an away match for Brabo is drawn the way round it was played', async () => {
    await db.fbMatches.put(stored({
      id: 'bm2', home: 'rbl', away: 'bra', braboHome: false, score: [3, 1], events: { chances: [{ minute: 10 }, { minute: 20 }] },
      credits: [{ i: 0, kind: 'goal', player: 'habit-1', name: 'Oak', unit: 'u', line: '' }, { i: 1, kind: 'opp-goal', player: 'p:rbl:1', name: 'Foe', line: '' }],
    }) as never);
    const t = (await loadTiles([ref('g2', { kind: 'giant', matchId: 'bm2', winner: 'bra', loser: 'rbl', gap: 3, score: [3, 1] })])).g2;
    expect(t).toMatchObject({ home: 'rbl', away: 'bra', score: [1, 3] });
    expect(t.goals.map((g) => `${g.name} ${g.side}`)).toEqual(['Oak 1', 'Foe 0']);
  });

  it('a match that cannot be read still has its tile from the story, with no scorers', async () => {
    const tiles = await loadTiles([
      ref('a', { kind: 'result', matchId: 'gone', home: 'sev', away: 'rafc', score: [4, 0], upset: false }),
      ref('b', { kind: 'giant', matchId: 'gone2', winner: 'rafc', loser: 'sev', gap: 3, score: [2, 1] }),
    ]);
    expect(tiles.a).toEqual({ id: 'gone', home: 'sev', away: 'rafc', score: [4, 0], goals: [] });
    expect(tiles.b).toMatchObject({ home: 'rafc', away: 'sev', score: [2, 1], goals: [] });
  });

  it('only result and giant stories get tiles', async () => {
    expect(await loadTiles([{ id: 'x', text: 't', group: 'moves' }, ref('y', { kind: 'master', headline: 'h', text: 't' })])).toEqual({});
  });
});

describe('the highlights', () => {
  const D = '2030-03-12';
  const seed = async (start = '2030-03-01') => {
    await db.fbSeasons.put({ id: 2, start } as never);
    await db.fbSave.put({ id: 'save', season: 2 } as never);
    await db.fbPeople.bulkPut([person('p1', 'Vale', 'sev'), person('p2', 'Dean', 'rafc')] as never);
  };

  it('finds the hat-trick and the biggest wins of the three days, in every division', async () => {
    await seed();
    await db.fbWorldMatches.bulkPut([
      world('2:2030-03-10:league:sev:rafc:1', 'sev', 'rafc', [4, 0], [{ personId: 'p1', minute: 3 }, { personId: 'p1', minute: 30 }, { personId: 'p1', minute: 50 }, { personId: 'p1', minute: 80 }]),
      world('2:2030-03-12:league:mbr:fca:1', 'mbr', 'fca', [0, 3], []),
      world('2:2030-03-09:league:ath:ray:1', 'ath', 'ray', [9, 0], []),
      world('2:2030-03-11:bigcup:ars:che:1', 'ars', 'che', [7, 0], [], 'bigcup'),
    ] as never);
    const list = (await loadHighlights([D]))[D];
    expect(list.map((h) => h.kind)).toEqual(['hat-trick', 'home-win', 'away-win']);
    expect(list[0]).toMatchObject({ name: 'Vale', goals: 4, club: 'sev' });
    expect(list[1]).toMatchObject({ by: 4, club: 'sev' });
    expect(list[2]).toMatchObject({ by: 3, club: 'fca' });
  });

  it('counts a Brabo match only when it has been watched', async () => {
    await seed();
    await db.fbWorldMatches.put(world('2:2030-03-10:league:sev:rafc:1', 'sev', 'rafc', [2, 0], []) as never);
    await db.fbMatches.bulkPut([
      stored({ id: 'b-unseen', date: '2030-03-11', watched: false, score: [8, 0] }), stored({ id: 'b-seen', date: '2030-03-11', watched: true, score: [5, 0] }),
    ] as never);
    const list = (await loadHighlights([D]))[D];
    expect(list.find((h) => h.kind === 'home-win')).toMatchObject({ by: 5, club: 'bra' });
    // and a match still waiting to be played is never counted, even if its row says watched
    await db.fbSave.put({ id: 'save', season: 2, waiting: [{ id: 'b-seen' }] } as never);
    expect((await loadHighlights([D]))[D].find((h) => h.kind === 'home-win')).toMatchObject({ by: 2, club: 'sev' });
  });

  it('shows none for an issue older than the oldest season still held, rather than wrong ones', async () => {
    await seed('2030-03-11');
    await db.fbWorldMatches.put(world('2:2030-03-11:league:sev:rafc:1', 'sev', 'rafc', [4, 0], []) as never);
    expect((await loadHighlights([D]))[D]).toEqual([]);
  });

  it('has nothing to read from with no matches', async () => {
    await seed();
    expect((await loadHighlights([D]))[D]).toEqual([]);
    expect(await loadHighlights([])).toEqual({});
  });
});

describe('who moved, on the front page', () => {
  // bra, b, c, d. R1: bra 1-0 b, c 0-0 d. R2: bra 0-2 c, b 1-0 d. R3: bra 0-0 d, b 2-0 c.
  const fixtures = { 8: [[['bra', 'b'], ['c', 'd']], [['bra', 'c'], ['b', 'd']], [['bra', 'd'], ['b', 'c']]] };
  const results = { 8: [
    { home: 'bra', away: 'b', score: [1, 0] }, { home: 'c', away: 'd', score: [0, 0] },
    { home: 'bra', away: 'c', score: [0, 2] }, { home: 'b', away: 'd', score: [1, 0] },
    { home: 'bra', away: 'd', score: [0, 0] }, { home: 'b', away: 'c', score: [2, 0] },
  ] };
  const seed = async (third: object | null, waiting: object[] = []) => {
    await db.fbSave.put({ id: 'save', season: 2, phase: 'off', day: 1, waiting } as never);
    await db.fbSeasons.put({ id: 2, start: '2030-03-01', fixtures, results, tierOf: { bra: 8, b: 8, c: 8, d: 8 }, deductions: {} } as never);
    // Matchdays 1 and 2 were watched; the first league match not watched is where the tables stop.
    await db.fbMatches.bulkPut([stored({ id: 'm1', away: 'b', opp: 'b' }), stored({ id: 'm2', away: 'c', opp: 'c' })] as never);
    if (third) await db.fbMatches.put(third as never);
  };
  const names = async () => (await loadWorldFront('2030-03-12')).moved.flatMap((g) => g.rows.map((r) => `${r.id} ${r.words}`));

  it('uses the matchday before when Brabo\'s match on the last one is not watched, in every division', async () => {
    await seed(stored({ id: 'm3', away: 'd', opp: 'd', watched: false }));
    expect(await names()).toEqual(['bra 1st to 3rd', 'b 4th to 2nd', 'c 2nd to 1st']);
  });

  it('uses the matchday before when there is no row for Brabo\'s match, or it is waiting', async () => {
    await seed(null);
    expect(await names()).toEqual(['bra 1st to 3rd', 'b 4th to 2nd', 'c 2nd to 1st']);
    await seed(stored({ id: 'm3', away: 'd', opp: 'd', watched: true }), [{ id: 'm3' }]);
    expect(await names()).toEqual(['bra 1st to 3rd', 'b 4th to 2nd', 'c 2nd to 1st']);
  });

  it('uses the last matchday once Brabo\'s match on it is watched', async () => {
    await seed(stored({ id: 'm3', away: 'd', opp: 'd', watched: true }));
    const moved = await loadWorldFront('2030-03-12');
    expect(moved.moved).toHaveLength(1);
    expect(moved.moved[0].name).toBe('Division Eight');
    expect(moved.moved[0].rows.map((r) => `${r.id} ${r.words} ${r.up ? 'up' : 'down'}`)).toEqual(['b 2nd to 1st up', 'c 1st to 2nd down']);
  });

  it('shows nothing once an old round is unseen, even with a newer one seen, and with two rounds unseen', async () => {
    await seed(stored({ id: 'm3', away: 'd', opp: 'd', watched: true }));
    await db.fbMatches.update('m2', { watched: false });
    expect((await loadWorldFront('2030-03-12')).moved).toEqual([]);
    await db.fbMatches.update('m3', { watched: false });
    expect((await loadWorldFront('2030-03-12')).moved).toEqual([]);
  });

  it('has no section and no next match with no season at all', async () => {
    expect(await loadWorldFront('2030-03-12')).toEqual({ front: null, taken: undefined, lead: undefined, moved: [] });
  });
});

describe('the clubs Brabo has played', () => {
  it('are the other side of watched matches only, and opens on Brabo\'s division', async () => {
    await db.fbSave.put({ id: 'save', season: 2, waiting: [{ id: 'w1' }] } as never);
    await db.fbSeasons.put({ id: 2, start: '2030-03-01', fixtures: {}, results: {}, tierOf: { bra: 8, sev: 8, rafc: 8, mbr: 8, fca: 8 }, deductions: {} } as never);
    await db.fbMatches.bulkPut([
      stored({ id: 'a', opp: 'sev', watched: true }), stored({ id: 'b', opp: 'rafc', watched: false }),
      stored({ id: 'w1', opp: 'mbr', watched: true }), stored({ id: 'c', opp: 'sev', watched: true, comp: 'bigcup' }),
    ] as never);
    const data = await loadWorldClubs();
    expect(data.played.sort()).toEqual(['sev']);
    expect(data.braboTier).toBe(8);
    expect(data.divisions.find((d) => d.tier === 8)!.clubs.map((c) => c.id)).toContain('bra');
  });

  it('is empty with no season', async () => {
    expect(await loadWorldClubs()).toEqual({ divisions: [], played: [], braboTier: undefined });
  });
});
