import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { contrast, kitOf } from '../../src/football/look/colours';

const css = readFileSync('src/styles/fb-b12-club.css', 'utf8');
const rule = css.match(/\.b12-cp-spot\s*\{([^}]*)\}/)![1];
const mix = (a: string, share: number): string => {
  const n = parseInt(a.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(c * share));
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
};

describe('the former-Brabo spotlight', () => {
  it('mixes 25% of the club colour with black, into the dark', () => {
    expect(rule).toMatch(/color-mix\(in srgb, var\(--k\) 25%, #000\)/);
  });
  it('"Former Brabo" reads at 4.5:1 or better on every club, at both ends of its ground', () => {
    const word = css.match(/\.b12-cp-spot > div > span\s*\{[^}]*color:\s*(#[0-9a-f]{6})/i)![1];
    for (const c of WORLD_CLUBS) {
      expect(contrast(word, mix(kitOf(c.id).k, 0.25)), c.id).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(word, '#17152a')).toBeGreaterThanOrEqual(4.5);
  });
});
