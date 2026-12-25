import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// NightOutSheet reads the database and portals into document.body, so its parts are pinned in the source and CSS.
const src = readFileSync('src/sheets/NightOut.tsx', 'utf8');
const css = readFileSync('src/sheets/logs.css', 'utf8');

describe('Night out, all neon (h11-night, board 5)', () => {
  it('puts the whole sheet on the street, under the neon sign', () => {
    expect(src).toMatch(/<Sheet title="Night out" [^\n]*Have a good one\.[^\n]*className="tlg tlg-outpg">\s*<Street n=/);
    expect(src).toMatch(/>Night out<\/text>/);
  });

  it('renders its fields: who, what you ate, the free meal, drinks, tonight, tomorrow and Save', () => {
    for (const s of ['With who, or where? Optional', 'name="What you ate"', 'Count it as this week', '<DrinkShelf ', 'name="Tonight, roughly"', 'Tomorrow, Health eases off', 'Save night out']) expect(src).toContain(s);
  });

  it('keeps words still: only the sign’s tube and the lights move, and they rest under reduced motion', () => {
    expect(css).toMatch(/@keyframes tlg-flick \{[^}]*opacity/);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.tlg-flick/);
  });

  it('keeps every line at 15 px or more', () => {
    expect(src).not.toMatch(/t1[234]\b/);
    for (const [, n] of css.matchAll(/font-size: (\d+(?:\.\d+)?)px/g)) expect(Number(n)).toBeGreaterThanOrEqual(15);
  });

  it('renders with no data: no drinks says so in words', () => {
    expect(src).toContain("'No drinks: Designated driver.'");
  });
});
