import { describe, expect, it } from 'vitest';
import { QUOTE_BANK, QUOTE_SITUATIONS, quoteFor, situationOf, type QuoteSituation } from '../../src/football/look/quotes';

const all = Object.values(QUOTE_BANK).flat();

describe('the quote bank', () => {
  it('has at least 24 lines, and some for every situation', () => {
    expect(all.length).toBeGreaterThanOrEqual(24);
    for (const s of QUOTE_SITUATIONS) expect(QUOTE_BANK[s].length, s).toBeGreaterThanOrEqual(4);
  });
  it('has no line twice, none too long to read on a phone, and every line is a finished sentence', () => {
    expect(new Set(all).size).toBe(all.length);
    for (const line of all) {
      expect(line.length, line).toBeLessThanOrEqual(140);
      expect(line, line).toMatch(/[.?!]$/);
    }
  });
  it('keeps off insults, slurs, accusations, betting, religion, politics, private lives and bodies', () => {
    const banned = /\b(idiot|stupid|fool|useless|cheat|cheats|cheated|corrupt|bribe|fixed|rigged|bet|bets|betting|odds|gamble|god|pray|church|vote|party|government|wife|husband|family|girlfriend|divorce|fat|thin|weight|ill|injured|sick|hate|damn|hell)\b/i;
    for (const line of all) expect(line, line).not.toMatch(banned);
  });
  it('about Brabo or a match, in the situations that name one', () => {
    for (const s of ['won', 'drawn', 'lost', 'soon', 'never'] as const) {
      for (const line of QUOTE_BANK[s]) expect(line, line).toMatch(/Brabo/);
    }
    for (const line of QUOTE_BANK.general) expect(line, line).toMatch(/Brabo|match|game|week|league|win|loss|point/i);
  });
});

describe('quoteFor', () => {
  it('is stable for one manager on one day, and draws from the situation', () => {
    for (const s of QUOTE_SITUATIONS) {
      const a = quoteFor('Linden Gray', s, '2030-03-10');
      expect(quoteFor('Linden Gray', s, '2030-03-10')).toBe(a);
      expect(QUOTE_BANK[s]).toContain(a);
    }
  });
  it('varies by manager and by day', () => {
    const names = ['Ada Frost', 'Bo Quill', 'Cal Reed', 'Dee Marsh', 'Eli Voss', 'Fay Holt', 'Gus Pyle', 'Hal Dunn'];
    expect(new Set(names.map((n) => quoteFor(n, 'general', '2030-03-10'))).size).toBeGreaterThan(2);
    const days = Array.from({ length: 12 }, (_, i) => quoteFor('Ada Frost', 'general', `2030-03-${10 + i}`));
    expect(new Set(days).size).toBeGreaterThan(2);
  });
  it('never repeats a line already on the page', () => {
    const taken: string[] = [];
    for (let i = 0; i < QUOTE_BANK.never.length; i++) {
      const q = quoteFor('Ada Frost', 'never', '2030-03-10', taken);
      expect(taken).not.toContain(q);
      taken.push(q);
    }
    expect(new Set(taken).size).toBe(QUOTE_BANK.never.length);
    // The situation's own lines run out: the general ones follow, still not repeating.
    const next = quoteFor('Ada Frost', 'never', '2030-03-10', taken);
    expect(taken).not.toContain(next);
    expect(QUOTE_BANK.general).toContain(next);
  });
  it('always answers, even with everything taken', () => {
    expect(typeof quoteFor('Ada Frost', 'won', '2030-03-10', all)).toBe('string');
  });
});

describe('situationOf', () => {
  const meet = (date: string, result: 'W' | 'D' | 'L') => ({ date, result });
  it('reads the last watched meeting from the manager\'s side', () => {
    expect(situationOf([meet('2030-01-02', 'W'), meet('2030-02-02', 'L')], false)).toBe<QuoteSituation>('won');
    expect(situationOf([meet('2030-02-02', 'D')], false)).toBe('drawn');
    expect(situationOf([meet('2030-02-02', 'W'), meet('2030-01-02', 'L')], false)).toBe('lost');
  });
  it('a meeting soon comes first, never met has no meetings, and a missing club is general', () => {
    expect(situationOf([meet('2030-02-02', 'L')], true)).toBe('soon');
    expect(situationOf([], false)).toBe('never');
    expect(situationOf(undefined, false)).toBe('general');
  });
});
