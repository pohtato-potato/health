import { describe, expect, it } from 'vitest';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { PATTERNS, patternCss, patternOf } from '../../src/football/look/patterns';

const KINDS = ['plain', 'stripes', 'hoops', 'halves', 'sash', 'sleeves', 'band'];

describe('club patterns', () => {
  it('has one for every club in divisions 1 to 8, and for nothing else', () => {
    const inPyramid = WORLD_CLUBS.filter((c) => c.division != null && c.division >= 1 && c.division <= 8).map((c) => c.id);
    expect(inPyramid.length).toBeGreaterThanOrEqual(90);
    for (const id of inPyramid) expect(PATTERNS[id], id).toBeDefined();
    const known = new Set(WORLD_CLUBS.map((c) => c.id));
    for (const id of Object.keys(PATTERNS)) expect(known.has(id), `${id} is not a club`).toBe(true);
    expect(Object.keys(PATTERNS).sort()).toEqual([...inPyramid].sort());
  });

  it('only uses the seven kinds, and uses most of them', () => {
    const used = new Set(Object.values(PATTERNS));
    for (const k of used) expect(KINDS).toContain(k);
    expect(used.size).toBeGreaterThanOrEqual(5);
  });

  it('matches some well-known home shirts', () => {
    expect(PATTERNS).toMatchObject({ bar: 'stripes', new: 'stripes', 'ct-spo': 'hoops' } as never);
  });

  it('patternOf falls back to plain for a club with none, and for an unknown id', () => {
    expect(patternOf('bar')).toBe('stripes');
    expect(patternOf('whu')).toBe('plain');
    expect(patternOf('nobody')).toBe('plain');
    expect(patternOf('constructor')).toBe('plain');
    expect(patternOf('__proto__')).toBe('plain');
  });

  it('patternCss builds each kind from --k and --t', () => {
    for (const [id, kind] of Object.entries(PATTERNS)) {
      const css = patternCss(id);
      expect(css, id).toContain('var(--k)');
      if (kind !== 'plain') expect(css, id).toContain('var(--t)');
    }
    expect(patternCss('nobody')).toBe('var(--k)');
    expect(patternCss('bar')).toContain('repeating-linear-gradient(90deg');
    expect(patternCss('ct-spo')).toContain('repeating-linear-gradient(180deg');
  });
});
