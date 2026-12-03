import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BRABO_INK, CREST_GROUND, PAGE_GROUND, RESULT_INK, TIER_INK, WORKOUT_INK, WORKOUT_ON_INK, WORKOUT_TEXT_INK, type WorkoutKey } from '../src/ui/inks';

function lum(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const KEYS = Object.keys(WORKOUT_INK) as WorkoutKey[];
const grounds = [PAGE_GROUND, ...CREST_GROUND];

describe('design tokens: contrast', () => {
  it.each(KEYS)('workout %s: its text colour reads on its fill', (k) => expect(ratio(WORKOUT_INK[k], WORKOUT_ON_INK[k])).toBeGreaterThanOrEqual(4.5));
  it.each(KEYS)('workout %s: its text variant reads on the page and the crest ground', (k) => { for (const g of grounds) expect(ratio(WORKOUT_TEXT_INK[k], g)).toBeGreaterThanOrEqual(4.5); });
  it('result inks read on the page', () => { for (const c of Object.values(RESULT_INK)) for (const g of grounds) expect(ratio(c, g)).toBeGreaterThanOrEqual(4.5); });
  it('win is Brabo orange', () => expect(RESULT_INK.win).toBe(BRABO_INK));
  it('tier inks read on the page', () => { for (const c of Object.values(TIER_INK)) for (const g of grounds) expect(ratio(c, g)).toBeGreaterThanOrEqual(4.5); });
  it('tokens.css mirrors the TS inks', () => {
    const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
    const tok = (n: string) => new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`, 'i').exec(css)?.[1]?.toLowerCase();
    const css2k: Record<WorkoutKey, string> = { A: 'h1', B: 'h2', G1: 'g1', G2: 'g2' };
    for (const k of KEYS) {
      expect(tok(`wk-${css2k[k]}`)).toBe(WORKOUT_INK[k]);
      expect(tok(`wk-${css2k[k]}-on`)).toBe(WORKOUT_ON_INK[k]);
      expect(tok(`wk-${css2k[k]}-text`)).toBe(WORKOUT_TEXT_INK[k]);
    }
    expect(tok('res-win')).toBe(RESULT_INK.win);
    expect(tok('res-draw')).toBe(RESULT_INK.draw);
    expect(tok('res-loss')).toBe(RESULT_INK.loss);
    expect(tok('tier-plated')).toBe(TIER_INK.Plated);
    expect(tok('tier-even')).toBe(TIER_INK.Even);
    expect(tok('tier-clean')).toBe(TIER_INK.Clean);
    expect(tok('tier-first-light')).toBe(TIER_INK['First light']);
  });
});
