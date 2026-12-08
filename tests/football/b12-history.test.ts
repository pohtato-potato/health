import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { boardLines, legendPlaques } from '../../src/football/look/honours';
import { newSeason2, OWN } from '../../src/football/store/season';
import type { FbSeason, StoredMatch } from '../../src/football/store/tables';
import { clubEras, clubRecord } from '../../src/football/story4/eras';
import { standings } from '../../src/football/table';

const monday = '2026-01-05';
const week = (i: number) => addDays(monday, i * 7);

function match(i: number, opts: Partial<StoredMatch> = {}): StoredMatch {
  return {
    id: `match-${i}`, date: addDays(monday, i), season: 1, day: i + 1, comp: 'league',
    home: OWN, away: 'opp', opp: 'opp', result: 'W', watched: true, ...opts,
  } as StoredMatch;
}
function season(id: number, tier: 4 | 5 | 6, up = false, title = false): FbSeason {
  const start = week((id - 1) * 4);
  const tables = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] } as NonNullable<FbSeason['final']>['tables'];
  tables[tier] = standings([{ home: OWN, away: 'opp', score: title ? [2, 0] : [0, 2] }], [OWN, 'opp']);
  return {
    ...newSeason2(id, start, []), tierOf: { [OWN]: tier }, dates: { 28: addDays(start, 27) },
    bigcup: { id: 'bigcup', name: 'The Big Cup', size: 2, rounds: [] }, tiercups: {},
    final: { tables, up: up ? { [tier]: [OWN] } : {}, down: {} },
  };
}

describe('the honours board', () => {
  it('is empty with nothing finished and watched', () => {
    expect(boardLines([], [])).toEqual([]);
    expect(boardLines([season(1, 6, true)], [match(0, { watched: false })])).toEqual([]);
  });

  it('lists a title and each single promotion, newest first, by season', () => {
    const seasons = [season(1, 6, true), season(2, 5, true), season(3, 4, false, true)];
    const lines = boardLines(seasons, []);
    expect(lines.map((l) => [l.season, l.text])).toEqual([
      [3, 'Division Four champions'], [2, 'Promoted to Division Four'], [1, 'Promoted to Division Five'],
    ].map(([n, t]) => [n, t]));
  });

  it('gives a single promotion that clubEras leaves out (an era needs two in a row)', () => {
    const one = [season(1, 6, true)];
    expect(clubEras(one, [])).toEqual([]);
    expect(boardLines(one, []).map((l) => l.text)).toEqual(['Promoted to Division Five']);
  });

  it('uses the same rules as the eras: an unwatched league match hides the title', () => {
    const s = [season(3, 4, false, true)];
    expect(boardLines(s, []).map((l) => l.text)).toEqual(['Division Four champions']);
    expect(boardLines(s, [match(60, { season: 3, watched: false })])).toEqual([]);
    expect(clubRecord(s, []).eras.map((e) => e.name)).toEqual(['The Div 4 title era']);
  });

  it('lists an unbeaten run after a watched loss, and a Big Cup only once its final is watched', () => {
    const run = Array.from({ length: 12 }, (_, i) => match(i, { result: i % 3 ? 'W' : 'D' }));
    const loss = match(12, { result: 'L' });
    expect(boardLines([], [...run, loss]).map((l) => l.text)).toEqual(['12 matches unbeaten']);
    expect(boardLines([], run)).toEqual([]);
    const s = season(1, 6);
    s.bigcup.winner = OWN;
    s.bigcup.rounds.push({ name: 'Final', day: 26, ties: [{ home: OWN, away: 'opp', winner: OWN }] });
    const final = match(25, { comp: 'bigcup', round: 'The Big Cup, Final' });
    expect(boardLines([s], [{ ...final, watched: false }])).toEqual([]);
    expect(boardLines([s], [final])).toMatchObject([{ season: 1, text: 'Won the Big Cup' }]);
  });
});

describe('legend plaques', () => {
  const honours = [
    { id: 'h1', name: 'Squats', real: false, on: '2026-11-02', why: 'sessions' },
    { id: 'h2', name: 'Pip', real: false, on: '2026-12-01', why: 'years' },
  ];
  it('lists newest first with the reason in words, the date and a number only for a rostered player', () => {
    const out = legendPlaques(honours, new Map([['h1', 4]]));
    expect(out.map((p) => p.name)).toEqual(['Pip', 'Squats']);
    expect(out[1]).toMatchObject({ reason: '300 sessions', date: '2 Nov', num: 4, known: true });
    expect(out[0]).toMatchObject({ reason: 'two years at the club', date: '1 Dec', known: false });
    expect(out[0].num).toBeUndefined();
  });
});
