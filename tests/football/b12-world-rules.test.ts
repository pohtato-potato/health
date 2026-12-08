import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { describe, expect, it } from 'vitest';
import { clubsOf, nextLine } from '../../src/football/look/worldFront';
import { BIG_WIN, goalsInWords, highlightsOf, winWords, type HGoal, type HMatch } from '../../src/football/look/worldHighlights';
import { lastMatchday, moveWords, ordinal, tableAtRound, whoMoved } from '../../src/football/look/worldMoved';
import { dateOfMatchId, issueDays } from '../../src/football/look/worldRoundup';
import { PIP_GAP, pipLanes, pipLeft, scorerLines, type TileGoal } from '../../src/football/look/worldTiles';
import { rangeLabel } from '../../src/screens/football/b12/world/RoundupParts';

describe('ordinal', () => {
  it('says 1st to 12th and 21st, with the teens as th', () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '23rd']);
  });
  it('words a move as "4th to 2nd"', () => {
    expect(moveWords({ id: 'x', from: 4, to: 2 })).toBe('4th to 2nd');
  });
});

// Four clubs, two matchdays. After round 1: a, c, d, b. After round 2: c, b, a, d.
const season = {
  tierOf: { a: 1, b: 1, c: 1, d: 1 } as Record<string, 1>,
  deductions: {},
  fixtures: { 1: [[['a', 'b'], ['c', 'd']], [['a', 'c'], ['b', 'd']]] },
  results: { 1: [
    { home: 'a', away: 'b', score: [1, 0] }, { home: 'c', away: 'd', score: [0, 0] },
    { home: 'a', away: 'c', score: [0, 2] }, { home: 'b', away: 'd', score: [1, 0] },
  ] },
} as never as Parameters<typeof whoMoved>[0];

describe('who moved', () => {
  it('reads the table as it stood after a matchday, not after the ones played ahead of it', () => {
    expect(tableAtRound(season, 1, 1).map((r) => r.id)).toEqual(['a', 'c', 'd', 'b']);
    expect(tableAtRound(season, 1, 2).map((r) => r.id)).toEqual(['c', 'b', 'a', 'd']);
  });
  it('lists only clubs that moved, the biggest moves first, then the higher new place', () => {
    expect(whoMoved(season, 1, 2).map((m) => `${m.id} ${moveWords(m)}`)).toEqual(['b 4th to 2nd', 'a 1st to 3rd', 'c 2nd to 1st', 'd 3rd to 4th']);
  });
  it('shows at most the limit, five by default', () => {
    expect(whoMoved(season, 1, 2, 3, 2).map((m) => m.id)).toEqual(['b', 'a']);
  });
  it('has no moves before a second matchday: there is no table to move from', () => {
    expect(whoMoved(season, 1, 1)).toEqual([]);
    expect(whoMoved(season, 1, 0)).toEqual([]);
  });
  it('a club that stayed put is not listed', () => {
    const still = { ...season, results: { 1: [{ home: 'a', away: 'b', score: [1, 0] }, { home: 'c', away: 'd', score: [0, 0] }, { home: 'a', away: 'c', score: [1, 0] }, { home: 'b', away: 'd', score: [0, 0] }] } } as never as typeof season;
    expect(whoMoved(still, 1, 2).map((m) => `${m.id} ${moveWords(m)}`)).toEqual(['c 2nd to 4th', 'd 3rd to 2nd', 'b 4th to 3rd']);
  });
});

describe('the last matchday that may be shown', () => {
  it('is the latest played when Brabo\'s match on it is watched', () => {
    expect(lastMatchday(season, 1, 'a', () => true)).toBe(2);
  });
  it('is the one before when Brabo\'s match on it is not watched, in every division', () => {
    const only1 = (home: string, away: string) => home === 'a' && away === 'b';
    expect(lastMatchday(season, 1, 'a', only1)).toBe(1);
  });
  it('stops before the first unseen round when two rounds are unseen', () => {
    expect(lastMatchday(season, 1, 'a', () => false)).toBe(0);
  });
  it('stops before an old unseen round even when a newer one was seen', () => {
    const only2 = (home: string, away: string) => home === 'a' && away === 'c';
    expect(lastMatchday(season, 1, 'a', only2)).toBe(0);
  });
  it("stops before Brabo's unseen round when the latest round has no Brabo match", () => {
    const play = (home: string, away: string) => ({ home, away, score: [1, 0] });
    const three = {
      tierOf: { a: 1, b: 1, c: 1, d: 1 }, deductions: {},
      fixtures: { 1: [[['a', 'b'], ['c', 'd']], [['c', 'b'], ['d', 'a']], [['c', 'd'], ['b', 'x']]] },
      results: { 1: [play('a', 'b'), play('c', 'd'), play('c', 'b'), play('d', 'a'), play('c', 'd'), play('b', 'x')] },
    } as never as typeof season;
    // Round 1 seen, round 2 (Brabo away at d) not: round 3 has no Brabo match and must not decide it.
    expect(lastMatchday(three, 1, 'a', (h, a) => h === 'a' && a === 'b')).toBe(1);
    expect(lastMatchday(three, 1, 'a', () => true)).toBe(3);
  });
  it('is the latest round when every Brabo match is seen', () => {
    expect(lastMatchday(season, 1, 'a', () => true)).toBe(2);
  });
  it('is the one before when Brabo\'s match on it has not been played, even if the others have', () => {
    const ahead = { ...season, results: { 1: [season.results[1]![0], season.results[1]![1], season.results[1]![3]] } } as never as typeof season;
    expect(lastMatchday(ahead, 1, 'a', () => true)).toBe(1);
  });
  it('is 0 before anything is played', () => {
    expect(lastMatchday({ ...season, results: { 1: [] } } as never as typeof season, 1, 'a', () => true)).toBe(0);
  });
});

const goal = (who: string, side: 0 | 1, own = false): HGoal => ({ who, name: who.toUpperCase(), side, ...(own ? { own: true } : {}) });
const game = (id: string, date: string, home: string, away: string, score: [number, number], goals: HGoal[] = [], comp = 'league'): HMatch => ({ id, date, comp, home, away, score, goals });

describe('round-up highlights', () => {
  it('a hat-trick needs three goals by one person that are not own goals', () => {
    const two = game('m1', '2030-03-10', 'h', 'a', [3, 0], [goal('p', 0), goal('p', 0), goal('p', 0, true)]);
    expect(highlightsOf([two]).some((h) => h.kind === 'hat-trick')).toBe(false);
    const three = game('m2', '2030-03-10', 'h', 'a', [3, 0], [goal('p', 0), goal('p', 0), goal('p', 0)]);
    expect(highlightsOf([three])[0]).toMatchObject({ kind: 'hat-trick', goals: 3, club: 'h', name: 'P' });
  });
  it('the hat-trick is the one with the most goals, then the latest', () => {
    const a = game('m1', '2030-03-10', 'h', 'a', [3, 0], [goal('p', 0), goal('p', 0), goal('p', 0)]);
    const b = game('m2', '2030-03-11', 'h2', 'a2', [3, 0], [goal('q', 0), goal('q', 0), goal('q', 0)]);
    const c = game('m3', '2030-03-09', 'h3', 'a3', [4, 0], [goal('r', 1), goal('r', 1), goal('r', 1), goal('r', 1)].map((g) => ({ ...g, side: 1 as const })));
    expect(highlightsOf([a, b])[0]).toMatchObject({ name: 'Q' });
    expect(highlightsOf([a, b, c])[0]).toMatchObject({ name: 'R', goals: 4, club: 'a3' });
  });
  it('the biggest home win and the biggest away win need a margin of two', () => {
    expect(BIG_WIN).toBe(2);
    expect(highlightsOf([game('m1', '2030-03-10', 'h', 'a', [1, 0]), game('m2', '2030-03-10', 'h', 'a', [1, 2])])).toEqual([]);
    const list = highlightsOf([game('m1', '2030-03-10', 'h', 'a', [4, 0]), game('m2', '2030-03-10', 'h', 'a', [3, 1]), game('m3', '2030-03-10', 'x', 'y', [0, 5])]);
    expect(list.map((h) => h.kind)).toEqual(['home-win', 'away-win']);
    expect(list[0]).toMatchObject({ by: 4, club: 'h' });
    expect(list[1]).toMatchObject({ by: 5, club: 'y' });
  });
  it('ties on the margin go to more goals in the match, then to the lower id', () => {
    const list = highlightsOf([game('m2', '2030-03-10', 'h', 'a', [3, 0]), game('m1', '2030-03-10', 'h', 'a', [4, 1]), game('m0', '2030-03-10', 'h', 'a', [4, 1])]);
    expect(list[0].match.id).toBe('m0');
  });
  it('leaves out what does not exist, and cup matches never count for a win', () => {
    expect(highlightsOf([])).toEqual([]);
    expect(highlightsOf([game('m1', '2030-03-10', 'h', 'a', [6, 0], [], 'bigcup')])).toEqual([]);
  });
  it('words them', () => {
    expect(winWords('home-win', 4)).toBe('Biggest home win, by 4 goals');
    expect(winWords('away-win', 2)).toBe('Biggest away win, by 2 goals');
    expect([3, 4, 5, 9, 10].map(goalsInWords)).toEqual(['three', 'four', 'five', 'nine', '10']);
  });
});

describe('the 90-minute line', () => {
  it('puts a goal at its minute of 90, and ends the line at 90 for the minutes after it', () => {
    expect(pipLeft(0)).toBe(0);
    expect(pipLeft(45)).toBe(50);
    expect(pipLeft(90)).toBe(100);
    expect(pipLeft(95)).toBe(100);
  });
  it('pips at the same minute do not hide each other', () => {
    const lanes = pipLanes([30, 30, 30]);
    expect(new Set(lanes).size).toBe(3);
  });
  it('pips close together take different lanes, pips apart share one', () => {
    const near = (PIP_GAP / 100) * 90 - 0.5;
    expect(pipLanes([10, 10 + near])).toEqual([0, 1]);
    expect(pipLanes([10, 10 + (PIP_GAP / 100) * 90 + 0.5])).toEqual([0, 0]);
  });
  it('keeps the input order, and no pip shares a lane with one closer than the gap', () => {
    const minutes = [88, 5, 5, 40, 41, 90, 12];
    const lanes = pipLanes(minutes);
    expect(lanes).toHaveLength(minutes.length);
    for (let i = 0; i < minutes.length; i++) for (let j = i + 1; j < minutes.length; j++) {
      if (lanes[i] === lanes[j]) expect(Math.abs(pipLeft(minutes[i]) - pipLeft(minutes[j])), `${i},${j}`).toBeGreaterThanOrEqual(PIP_GAP);
    }
  });
  it('an empty line has no lanes', () => {
    expect(pipLanes([])).toEqual([]);
  });
});

describe('scorers under their side', () => {
  const goals: TileGoal[] = [
    { minute: 44, side: 0, name: 'Vale', link: { kind: 'person', id: 'v' } },
    { minute: 8, side: 0, name: 'Vale', link: { kind: 'person', id: 'v' } },
    { minute: 20, side: 0, name: 'Moss', own: true, link: { kind: 'person', id: 'm' } },
    { minute: 70, side: 1, name: 'Dean' },
  ];
  it('lists a scorer once with his minutes in order', () => {
    expect(scorerLines(goals, 0).map((l) => `${l.name} ${l.minutes.join(',')}${l.own ? ' own' : ''}`)).toEqual(['Vale 8,44', 'Moss 20 own']);
    expect(scorerLines(goals, 1)).toEqual([{ name: 'Dean', minutes: [70], own: false, link: undefined }]);
  });
});

describe('what a story is about', () => {
  it('a result is about its winner first, then the other side', () => {
    expect(clubsOf({ facts: { kind: 'result', matchId: 'm', home: 'oak', away: 'fen', score: [0, 3], upset: false } })).toEqual(['fen', 'oak']);
    expect(clubsOf({ facts: { kind: 'result', matchId: 'm', home: 'oak', away: 'fen', score: [1, 1], upset: false } })).toEqual(['oak', 'fen']);
  });
  it('a move is about the club he joined; a giant about its winner', () => {
    expect(clubsOf({ facts: { kind: 'transfer', personId: 'p', from: 'oak', to: 'fen', deadline: false, size: 'big' } })).toEqual(['fen']);
    expect(clubsOf({ facts: { kind: 'giant', matchId: 'm', winner: 'oak', loser: 'fen', gap: 3, score: [2, 1] } })).toEqual(['oak', 'fen']);
  });
  it('a story that names clubs only through its subjects uses those; one with none is about no club', () => {
    expect(clubsOf({ facts: { kind: 'master', headline: 'h', text: 't' }, who: [{ kind: 'club', id: 'oak', name: 'Oakfield' }, { kind: 'person', id: 'p', name: 'P' }] })).toEqual(['oak']);
    expect(clubsOf({ facts: { kind: 'master', headline: 'h', text: 't' } })).toEqual([]);
    expect(clubsOf({})).toEqual([]);
  });
});

describe('Brabo\'s next match line', () => {
  it('says the day, the venue and how it went last time, from Brabo\'s side', () => {
    const f = { day: 17, comp: 'league', braboHome: false };
    expect(nextLine(f, { for: 2, against: 0 })).toBe('Day 17 · away · last time 2–0 to us');
    expect(nextLine(f, { for: 0, against: 1 })).toBe('Day 17 · away · last time 1–0 to them');
    expect(nextLine(f, { for: 1, against: 1 })).toBe('Day 17 · away · last time 1–1');
    expect(nextLine({ ...f, braboHome: true })).toBe('Day 17 · home');
  });
  it('names the round of a cup tie, and says no venue for a neutral one', () => {
    expect(nextLine({ day: 20, comp: 'bigcup', round: 'Big Cup, Final', braboHome: false })).toBe('Day 20 · Big Cup, Final');
  });
});

describe('the round-up dates', () => {
  it('reads a world match\'s date from its id', () => {
    expect(dateOfMatchId('2:2030-03-10:league:oak:fen:1')).toBe('2030-03-10');
    expect(dateOfMatchId('round-14')).toBeUndefined();
  });
  it('an issue covers its own day and the two before', () => {
    expect(issueDays('2030-03-12')).toEqual(['2030-03-10', '2030-03-12']);
  });
  it('labels the range', () => {
    expect(rangeLabel('2030-03-12')).toBe('10 to 12 Mar');
    expect(rangeLabel('2030-04-01')).toBe('30 Mar to 1 Apr');
  });
});
