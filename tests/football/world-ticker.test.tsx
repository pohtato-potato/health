import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { joinScore } from '../../src/football/look/score';
import { deciding, mattering, tickerAt, type FinalDay } from '../../src/football/world/ticker';
import type { Row } from '../../src/football/table';
import type { WorldMatch } from '../../src/football/world/types';
import { WdTickerView } from '../../src/screens/football/world/WdTicker';

const game = (id: string, home: string, away: string, goals: [string, number, boolean?][]): WorldMatch => ({
  id, season: 2, day: 22, comp: 'league', home, away,
  score: [goals.filter(([p, , own]) => (p.startsWith(home) ? !own : !!own)).length, goals.filter(([p, , own]) => (p.startsWith(away) ? !own : !!own)).length],
  scorers: goals.map(([personId, minute, own]) => ({ personId, minute, ...(own ? { own: true } : {}) })), cards: [],
});
const sideOf = (m: WorldMatch, id: string) => (id.startsWith(m.home) ? 0 : 1);
const row = (id: string, pts: number): Row => ({ id, p: 21, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts, form: [] });

describe('the final-day ticker', () => {
  const m = game('a', 'oak', 'fen', [['oak-1', 12], ['fen-1', 40], ['oak-2', 67], ['oak-3', 90, true]]);

  it('is 0–0 at minute 0, and a goal stored at 67 shows from 67', () => {
    expect(tickerAt([m], 0, sideOf)[0].score).toEqual([0, 0]);
    expect(tickerAt([m], 66, sideOf)[0].score).toEqual([1, 1]);
    expect(tickerAt([m], 67, sideOf)[0].score).toEqual([2, 1]);
  });

  it('counts an own goal for the other side, and full time is the stored score', () => {
    expect(tickerAt([m], 999, sideOf)[0].score).toEqual([2, 2]);
    expect(tickerAt([game('b', 'oak', 'fen', [['oak-1', 5], ['oak-2', 6, true]])], 999, sideOf)[0].score).toEqual([1, 1]);
  });

  it('lists only the matches that decide something', () => {
    const table = [row('t1', 50), row('t2', 49), row('t3', 40), row('t4', 38), row('t5', 30), row('t6', 29), row('t7', 20), row('t8', 19), row('t9', 12), row('t10', 11), row('t11', 10), row('t12', 9)];
    const live = deciding(table, 3);
    expect(live.has('t1') && live.has('t3') && live.has('t9')).toBe(true);
    expect(live.has('t5') && live.has('t6')).toBe(false);
    const day = [game('x', 't5', 't6', []), game('y', 't3', 't4', []), game('z', 't2', 't8', [])];
    const tierOf = Object.fromEntries(table.map((r) => [r.id, 1]));
    expect(mattering(day, { 1: table }, tierOf, 3).map((x) => x.id)).toEqual(['y', 'z']);
  });

  it('ticker in step: at minute 30 the ticker shows only goals up to 30, and Brabo is only "playing"', () => {
    const day: FinalDay = { date: '2031-05-01', matches: [m], sideOf, names: (id) => id,
      brabo: { id: 'b1', home: 'brabo', away: 'zur' } };
    const at30 = html(<WdTickerView day={day} minute={30} compact />);
    expect(at30).toContain(`oak ${joinScore(1, 0)} fen`);
    expect(at30).not.toContain(joinScore(1, 1));
    expect(at30).not.toContain('brabo');
    const at40 = html(<WdTickerView day={day} minute={40} compact />);
    expect(at40).toContain(`oak ${joinScore(1, 1)} fen`);
    const world = html(<WdTickerView day={day} />);
    expect(world).toContain('brabo v zur: playing');
    expect(world).toContain(`oak ${joinScore(2, 2)} fen`);
    expect(html(<WdTickerView day={{ ...day, brabo: { ...day.brabo!, score: [2, 0] } }} />)).toContain(`brabo ${joinScore(2, 0)} zur`);
  });
});
