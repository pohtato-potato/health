import { describe, expect, it } from 'vitest';
import { leagueFixtures } from '../../src/football/calendar';
import { advance, bracketFrom16, drawBigCup2, type CupClub } from '../../src/football/pyramid/cups';
import { WORLD_CLUBS } from '../../src/football/data/world';
import type { Tier } from '../../src/football/types';
import { calledUp, EVENTS, INVENTED, nextEvent, NATIONS, worldCupGroups, type EventState } from '../../src/football/events';
import { rng } from '../../src/football/rng';

describe('league fixtures', () => {
  it('fixtures: 22 rounds of 6, each pair home and away, nobody twice in a round', () => {
    const ids = WORLD_CLUBS.filter((c) => c.division === 6).map((c) => c.id);
    const fx = leagueFixtures(ids, 7);
    expect(fx).toHaveLength(22);
    const seen = new Set<string>();
    for (const rd of fx) {
      expect(rd).toHaveLength(6);
      const inRound = rd.flat();
      expect(new Set(inRound).size).toBe(12);
      for (const [h, a] of rd) seen.add(`${h}>${a}`);
    }
    expect(seen.size).toBe(12 * 11);
  });
});

describe('cups', () => {
  const clubs: CupClub[] = Array.from({ length: 128 }, (_, i) => ({ id: `c${i}`, tier: (1 + i % 8) as Tier, rating: 65 + i % 35 }));
  it('advances winners in order, and the bracket from the last 16 has 16 clubs', () => {
    let b = drawBigCup2(clubs, [], 'c0', rng(4));
    for (let i = 0; i < b.rounds.length; i++) {
      const res: Record<string, { score: [number, number] }> = {};
      for (const t of b.rounds[i].ties) if (t.away) res[`${t.home}-${t.away}`] = { score: [1, 0] };
      b = advance(b, i, res);
    }
    expect(b.rounds[1].ties).toHaveLength(32);
    expect(bracketFrom16(b)[0].ties).toHaveLength(8);
    expect(b.winner).toBeTruthy();
  });
});

describe('events and the World Cup', () => {
  it('rotates the World Cup and the Nations Cup every fourth season, offset by 2', () => {
    let st: EventState = { used: [], clubWorldDue: false };
    const seen: string[] = [];
    for (let s = 1; s <= 8; s++) { const e = nextEvent(s, st, rng(s)); st = e.state; seen.push(e.id); }
    expect(seen[3]).toBe('worldcup'); expect(seen[7]).toBe('worldcup');
    expect(seen[1]).toBe('nations'); expect(seen[5]).toBe('nations');
  });
  it('draws invented events without repeats until all 12 have run', () => {
    let st: EventState = { used: [], clubWorldDue: false };
    const got: string[] = [];
    for (let s = 1; got.length < 12; s++) { const e = nextEvent(s, st, rng(s)); st = e.state; if (INVENTED.includes(e.id)) got.push(e.id); }
    expect(new Set(got).size).toBe(12);
    expect(EVENTS.supercup.days).toBe(1);
    expect(EVENTS.worldcup.days).toBe(7);
  });
  it('48 nations, 16 groups of 3, group day 1 a double-header for the first nation', () => {
    expect(NATIONS).toHaveLength(48);
    const wc = worldCupGroups(NATIONS, rng(1), 'bel');
    expect(wc.groups).toHaveLength(16);
    for (const g of wc.groups) expect(g).toHaveLength(3);
    expect(wc.days[0].matches.filter((m) => m.includes('bel'))).toHaveLength(2);
    expect(wc.days[1].matches.filter((m) => m.includes('bel'))).toHaveLength(0);
    expect(wc.days).toHaveLength(7);
  });
  it('call-ups need about Crown League level for the strongest nations', () => {
    expect(calledUp(12, 95)).toBe(false);
    expect(calledUp(18.2, 95)).toBe(true);
    expect(calledUp(12, 58)).toBe(true);
    expect(calledUp(8, 40)).toBe(true);
  });
});
