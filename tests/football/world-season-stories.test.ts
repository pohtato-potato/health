import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { nemesisNoteOf } from '../../src/football/store/hooks';
import type { StoredMatch } from '../../src/football/store/tables';
import { visibleStories } from '../../src/football/world/stories';
import {
  bigClubWatching, giantKillers, milestones, nemesisOf, seasonStories, type FormRow, type NemesisMatch,
} from '../../src/football/world/seasonStories';
import type { Person, WorldMatch } from '../../src/football/world/types';
import { worldWithPeople } from './fixture3a';

const date = '2031-03-10';
const person = (id: string, o: Partial<Person> = {}): Person => ({
  id, kind: 'player', clubId: 'oak', name: id, born: '2000-01-01', nation: 'X', position: 'FW', rating: 70, potential: 75, form: [],
  season: { goals: 0, yellows: 0, reds: 0, apps: 0 }, total: { goals: 0, apps: 0 }, clubs: [{ clubId: 'oak', from: '2025-01-01' }], retired: null, ...o,
});
const game = (scorers: string[]): WorldMatch => ({ id: `2:${date}:league:oak:fen:0`, season: 2, day: 5, comp: 'league', home: 'oak', away: 'fen',
  score: [scorers.length, 0], scorers: scorers.map((personId, i) => ({ personId, minute: 10 + i })), cards: [] });

describe('milestones', () => {
  const night = (matches: WorldMatch[], people: Person[], extra = {}) => ({
    date, matches, people: new Map(people.map((p) => [p.id, p])), tierOf: { oak: 1, fen: 2, low: 4 }, seasonStarts: ['2030-02-01', '2031-01-20'], ...extra,
  });

  it('writes a hat-trick and a 100th goal, but only once a goal story has not told it', () => {
    const striker = person('striker', { total: { goals: 12, apps: 40 } });
    const stories = milestones(night([game(['striker', 'striker', 'striker'])], [striker]));
    expect(stories.map((s) => s.facts)).toMatchObject([{ kind: 'milestone', what: 'hat-trick', personId: 'striker' }]);
    const hundred = person('old-hand', { total: { goals: 101, apps: 300 } });
    expect(milestones(night([game(['old-hand', 'old-hand'])], [hundred])).map((s) => s.facts)).toMatchObject([{ what: 'hundred' }]);
    expect(milestones(night([game(['striker', 'striker', 'striker'])], [striker], { told: new Set([`striker:${game([]).id}`]) }))).toEqual([]);
    expect(milestones(night([game(['striker', 'striker'])], [striker]))).toEqual([]);
    expect(milestones(night([game(['old-hand'])], [person('old-hand', { total: { goals: 150, apps: 300 } })]))).toEqual([]);
  });

  it('a big move needs rating 85 and a higher division', () => {
    const mover = (rating: number, to: string) => person('star', { rating, clubId: to, clubs: [{ clubId: 'fen', from: '2025-01-01', to: date }, { clubId: to, from: date }] });
    expect(milestones(night([], [mover(88, 'oak')])).map((s) => s.facts)).toMatchObject([{ what: 'big-move', clubId: 'oak', from: 'fen' }]);
    expect(milestones(night([], [mover(80, 'oak')]))).toEqual([]);
    expect(milestones(night([], [mover(88, 'low')]))).toEqual([]);
  });

  it('a tenth season at one club is written on the first day of that season only', () => {
    const starts = Array.from({ length: 9 }, (_, i) => `${2023 + i}-01-20`);
    const lifer = person('lifer', { clubs: [{ clubId: 'oak', from: '2022-06-01' }] });
    const day = starts.at(-1)!;
    expect(milestones({ ...night([], [lifer]), date: day, seasonStarts: starts }).map((s) => s.facts)).toMatchObject([{ what: 'tenth-season' }]);
    expect(milestones({ ...night([], [lifer]), date: addOne(day), seasonStarts: starts })).toEqual([]);
    expect(milestones({ ...night([], [lifer]), date: day, seasonStarts: starts.slice(1) })).toEqual([]);
  });
});
const addOne = (d: string) => `${d.slice(0, 8)}${String(Number(d.slice(8)) + 1).padStart(2, '0')}`;

describe('giant-killers', () => {
  const tierOf = { big: 1, mid: 3, small: 4, tiny: 6 };
  it('a win by a club 3 or more divisions lower, weighted by the gap', () => {
    const [s] = giantKillers([{ matchId: 'm1', home: 'big', away: 'tiny', score: [0, 1] }], tierOf, date);
    expect(s.facts).toMatchObject({ kind: 'giant', winner: 'tiny', loser: 'big', gap: 5 });
    expect(s.weight).toBe(100);
    expect(giantKillers([{ matchId: 'm', home: 'big', away: 'small', score: [0, 1] }], tierOf, date)[0].weight).toBe(80);
    expect(giantKillers([{ matchId: 'm', home: 'big', away: 'mid', score: [0, 1] }], tierOf, date)).toEqual([]); // 2 divisions
    expect(giantKillers([{ matchId: 'm', home: 'big', away: 'tiny', score: [2, 0] }], tierOf, date)).toEqual([]); // the big club won
  });
  it('decides a draw on penalties and skips one with no winner', () => {
    expect(giantKillers([{ matchId: 'm', home: 'big', away: 'tiny', score: [1, 1], pens: [3, 4] }], tierOf, date)).toHaveLength(1);
    expect(giantKillers([{ matchId: 'm', home: 'big', away: 'tiny', score: [1, 1] }], tierOf, date)).toEqual([]);
  });
  it("Brabo's own is hidden until the match is watched", () => {
    const stories = giantKillers([{ matchId: 'b1', home: 'big', away: 'brabo', score: [0, 1], spoils: 'b1' },
      { matchId: 'w1', home: 'big', away: 'tiny', score: [0, 1] }], { ...tierOf, brabo: 5 }, date);
    expect(visibleStories(stories, () => false).map((s) => s.facts)).toMatchObject([{ matchId: 'w1' }]);
    expect(visibleStories(stories, () => true)).toHaveLength(2);
  });
});

describe('the nemesis', () => {
  const lose = (opp: string, scorers: string[] = [], o: Partial<NemesisMatch> = {}): NemesisMatch => ({ season: 3, comp: 'league', opp, result: 'L', scorers, ...o });
  const now = { season: 3 };

  it('no clear nemesis: a tie, or a lead of one, gives none; a clear new leader replaces the old', () => {
    expect(nemesisOf([], now)).toBeUndefined();
    expect(nemesisOf([lose('a'), lose('b')], now)).toBeUndefined();
    expect(nemesisOf([lose('a'), lose('a'), lose('b'), lose('b')], now)).toBeUndefined();
    expect(nemesisOf([lose('a'), lose('a'), lose('b')], now)).toBeUndefined();
    const first = [lose('a'), lose('a'), lose('a')];
    expect(nemesisOf(first, now)).toEqual({ id: 'a', kind: 'club' });
    const later = [...first, lose('b'), lose('b'), lose('b'), lose('b'), lose('b')];
    expect(nemesisOf(later, now)).toEqual({ id: 'b', kind: 'club' });
    // and the lead lost again when the other catches up
    expect(nemesisOf([...later, lose('a'), lose('a'), lose('a')], now)).toBeUndefined();
  });

  it('a person who scores against Brabo leads, a cup exit counts double, and old seasons drop out', () => {
    const goals = [lose('a', ['pat']), { ...lose('b', ['pat']), result: 'D' as const }, { ...lose('c', ['pat']), result: 'D' as const }];
    expect(nemesisOf(goals, now)).toEqual({ id: 'pat', kind: 'person' });
    expect(nemesisOf([lose('a', [], { comp: 'bigcup' }), lose('a', [], { comp: 'bigcup' })], now)).toEqual({ id: 'a', kind: 'club' });
    expect(nemesisOf([lose('a', [], { season: 1 }), lose('a', [], { season: 1 }), lose('a', [], { season: 1 })], now)).toBeUndefined();
    expect(nemesisOf([lose('a', [], { season: 2 }), lose('a', [], { season: 2 })], now)).toEqual({ id: 'a', kind: 'club' });
  });

  it('a manager counts only when he has beaten Brabo with more than one club had', () => {
    const one = [lose('a', [], { managerId: 'm' }), lose('a', [], { managerId: 'm' })];
    expect(nemesisOf(one, now)).toEqual({ id: 'a', kind: 'club' });
    const moved = [...one, lose('b', [], { managerId: 'm' }), lose('b', [], { managerId: 'm' }), lose('b', [], { managerId: 'm' })];
    expect(nemesisOf(moved, now)).toEqual({ id: 'm', kind: 'manager' });
  });

  it("is shown on Tonight's preview only when he meets Brabo, from the nemesis the fold kept", async () => {
    const w = await worldWithPeople('2026-12-06');
    const save = { ...w.save, season: 3, switch3a: { on: '2026-12-06' }, nemesis: { id: 'pat', as: 'person' as const } };
    await db.fbPeople.bulkPut([person('pat', { name: 'Pat Orme', clubId: 'tarn' }), person('lee', { name: 'Lee Fox', clubId: 'elm' })]);
    expect(await nemesisNoteOf(save, '2027-02-01', 'tarn')).toContain('Pat Orme plays for them');
    expect(await nemesisNoteOf(save, '2027-02-01', 'elm')).toBeUndefined();
    expect(await nemesisNoteOf(save, '2027-02-01', undefined)).toBeUndefined();
    expect(await nemesisNoteOf({ ...save, nemesis: null }, '2027-02-01', 'tarn')).toBeUndefined();
  });

  it('the fold keeps the nemesis from watched matches only', async () => {
    const w = await worldWithPeople('2026-12-06');
    const hit = (id: string, watched: boolean) => ({ id, date: '2026-12-05', season: w.season.id, comp: 'league', opp: 'tarn', result: 'D', watched,
      credits: [{ i: 0, kind: 'opp-goal', player: 'pat', name: 'Pat Orme', line: '' }] }) as unknown as StoredMatch;
    w.past = [hit('m1', true), hit('m2', true), hit('m3', false)];
    seasonStories(w, '2026-12-07');
    expect(w.save.nemesis).toEqual({ id: 'pat', as: 'person' });
    w.past = [hit('m1', true), hit('m3', false)];
    seasonStories(w, '2026-12-08');
    expect(w.save.nemesis).toBeNull();
  });
});

describe('a big club watching', () => {
  const rows = (habitMean: number): FormRow[] => [
    { id: 'habit:walk', clubId: 'oak', tier: 3, form: [habitMean, habitMean, habitMean], habitId: 'walk' },
    ...Array.from({ length: 19 }, (_, i) => ({ id: `p${i}`, clubId: 'fen', tier: 3, form: [6, 6, 6] })),
  ];
  const topClubs = ['top1', 'top2', 'oak'];
  const run = (days: number, from: Record<string, number> = {}, watchedOn?: string) => {
    let state: { run: Record<string, number>; watchedOn?: string } = { run: from, watchedOn };
    const told: string[] = [];
    for (let d = 1; d <= days; d++) {
      const day = `2031-04-${String(d).padStart(2, '0')}`;
      const out = bigClubWatching({ date: day, players: rows(9), topClubs, run: state.run, watchedOn: state.watchedOn, seed: 7 });
      state = { run: out.run, watchedOn: out.watchedOn };
      told.push(...out.stories.map((s) => `${day}:${(s.facts as { clubId: string }).clubId}`));
    }
    return told;
  };

  it('fires after 21 days in the top 5%, at most once a fortnight, never for another division club or his own', () => {
    const told = run(28);
    expect(told).toHaveLength(1);
    expect(told[0].startsWith('2031-04-21:')).toBe(true);
    expect(told[0]).toMatch(/top[12]$/);
    expect(run(20)).toEqual([]);
    expect(run(1, { walk: 20 }, '2031-03-30')).toEqual([]); // inside the fortnight
    expect(run(1, { walk: 20 }, '2031-03-01')).toHaveLength(1);
  });

  it('a habit player who is not in the top 5% never builds a run, and the run resets when form drops', () => {
    expect(bigClubWatching({ date, players: rows(5), topClubs, run: { walk: 10 }, seed: 1 }).run).toEqual({});
  });

  it('changes no squad state', () => {
    const players = rows(9);
    const before = structuredClone(players);
    bigClubWatching({ date, players, topClubs, run: { walk: 20 }, seed: 1 });
    expect(players).toEqual(before);
  });
});

describe('seasonStories on a night', () => {
  it('writes a changed nemesis once, and nothing for a quiet night', async () => {
    const w = await worldWithPeople('2026-12-06');
    const before = w.stories.length;
    seasonStories(w, '2026-12-07');
    expect(w.stories.length).toBe(before);
    expect(w.save.nemesis ?? null).toBeNull();
  });
});
