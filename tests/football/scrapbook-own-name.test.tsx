import './helpers/windowStub';
import { describe, expect, it } from 'vitest';
import { scrapbook } from '../../src/football/seasonStory';
import { matchRows } from '../../src/football/store/exportRows';
import type { FbSeason, StoredMatch } from '../../src/football/store/tables';
import { allAxes, type ChanceEvent } from '../../src/football/types';
import { clubName } from '../../src/screens/football/match/MatchBits';
import { sideName } from '../../src/screens/football/story/StoryHome';

const scr = { minute: 61, pct: 14, tag: 'SCREAMER', side: 'atk', ok: true } as ChanceEvent;
const m = (id: string, opp: string, comp: StoredMatch['comp']): StoredMatch => ({
  id, date: '2026-10-01', season: 1, day: 1, comp, home: 'bra', away: opp, opp, braboHome: true, values: allAxes(10), flags: {},
  events: { seed: 1, chances: [scr], score: [2, 0], xg: [1, 1], moments: [] }, score: [2, 0], result: 'W', watched: true, rotation: false, auto: false,
});
const season = { id: 1, tierOf: { bra: 5 }, bigcup: { id: 'bigcup', name: 'The Big Cup', size: 128, rounds: [] }, tiercups: {} } as unknown as FbSeason;

describe('the owner club is never a nation', () => {
  it("reads 'bra' as Brabo in a club match and a real World Cup tie against Brazil as Brazil", () => {
    expect(sideName('bra')).toBe('Brabo');
    expect(sideName('nat:bra')).toBe('Brazil');
    const cards = scrapbook([m('a', 'nat:bra', 'worldcup')], [season], sideName);
    expect(cards[0].line).toBe('Brabo 2–0 Brazil');
    expect(clubName('bra')).toBe('Brabo');
  });
  it('names a World Cup opponent in the workbook, not its id', () => {
    expect(matchRows([m('b', 'nat:bra', 'worldcup')])[0].opponent).toBe('Brazil');
  });
});
