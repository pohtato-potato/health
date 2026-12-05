import { describe, expect, it } from 'vitest';
import { BACK, BACK_FITS } from '../../src/football/data/backpage';
import { PRESS } from '../../src/football/data/press';
import { STUDIO, STUDIO_FITS } from '../../src/football/data/studio';
import { allTemplates, lineFits, pickLine, type Facts, type Fit, type LineKind } from '../../src/football/news';
import { fitOf } from '../../src/football/store/lines';
import type { StoredMatch } from '../../src/football/store/tables';
import { hashSeed, rng } from '../../src/football/rng';

const FITS: Fit[] = ['win', 'draw', 'loss', 'pens-won', 'pens-lost'];
const GROUPS = ['win', 'loss', 'draw', 'screamer', 'heartbreak', 'rival', 'promotion', 'relegation', 'streak', 'cup', 'world', 'oldself', 'fouram', 'rotation', 'general'];
const KINDS: LineKind[] = ['press', 'back', 'studio'];
const FULL = { club: 'Brabo', opp: 'Ostend', score: '2–3', minute: 63, pct: 18, streak: 4, axis: 'Pace', tier: 'Division Five' };
const resultOf = (f: Fit): Facts['result'] => (f === 'win' || f === 'pens-won' ? 'win' : f === 'draw' ? 'draw' : 'loss');

describe('lines fit the result', () => {
  it('never picks a line whose fits exclude the night', () => {
    expect(allTemplates('press').length).toBeGreaterThan(0);
    for (const kind of KINDS) for (const situation of GROUPS) for (const fit of FITS) for (let s = 0; s < 40; s++) {
      const facts: Facts = { ...FULL, situation, result: resultOf(fit), fit, date: '2030-03-10' };
      const got = pickLine(kind, facts, [], rng(hashSeed('fit', kind, situation, fit, String(s))));
      const fits = lineFits(kind, got.id);
      expect(!fits || fits.includes(fit), `${kind} ${situation} ${fit}: ${got.text}`).toBe(true);
    }
  });

  it('even when every line was used lately, the one taken longest ago still fits the night', () => {
    for (const kind of KINDS) for (const fit of FITS) {
      const facts: Facts = { ...FULL, situation: 'general', result: resultOf(fit), fit, date: '2030-03-10' };
      // Every line of the kind used the day before.
      const used: { id: string; date: string }[] = [];
      for (let s = 0; s < 400; s++) {
        const got = pickLine(kind, facts, used, rng(hashSeed('all', kind, fit, String(s))));
        if (!used.some((u) => u.id === got.id)) used.push({ id: got.id, date: '2030-03-09' });
      }
      const got = pickLine(kind, facts, used, rng(hashSeed('last', kind, fit)));
      const fits = lineFits(kind, got.id);
      expect(!fits || fits.includes(fit), `${kind} ${fit}`).toBe(true);
    }
  });

  it('a derby lost never asks what beating the rival means', () => {
    for (let s = 0; s < 200; s++) {
      const facts: Facts = { ...FULL, situation: 'rival', result: 'loss', fit: 'loss', date: '2030-03-10' };
      const got = pickLine('press', facts, [], rng(hashSeed('reg', String(s))));
      expect(got.parts[0]).not.toBe('Beating Ostend again. What does it mean?');
    }
  });

  it('the rival group has lines for a loss, a draw and any result', () => {
    const rival = PRESS.filter((p) => p.when === 'rival');
    expect(rival.filter((p) => p.fits?.includes('loss')).length).toBeGreaterThanOrEqual(3);
    expect(rival.filter((p) => p.fits?.includes('draw')).length).toBeGreaterThanOrEqual(2);
    expect(rival.filter((p) => !p.fits).length).toBeGreaterThanOrEqual(2);
  });

  it('every tagged back and studio line exists in its bank', () => {
    for (const [g, m] of Object.entries(BACK_FITS)) for (const t of Object.keys(m)) expect(BACK[g], `${g}: ${t}`).toContain(t);
    for (const [g, m] of Object.entries(STUDIO_FITS)) for (const t of Object.keys(m)) expect(STUDIO[g].map((x) => x[0]), `${g}: ${t}`).toContain(t);
  });

  it('a shoot-out is its own kind of result', () => {
    const m = (result: 'W' | 'L' | 'D', pens?: [number, number]) => ({ result, pens }) as StoredMatch;
    expect(fitOf(m('W', [4, 3]))).toBe('pens-won');
    expect(fitOf(m('L', [3, 4]))).toBe('pens-lost');
    expect(fitOf(m('W'))).toBe('win');
    expect(fitOf(m('D'))).toBe('draw');
  });
});
