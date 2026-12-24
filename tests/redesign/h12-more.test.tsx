import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// MoreSheet reads the database through hooks, so its rows are pinned in the source and the stylesheet.
const src = readFileSync('src/sheets/LogSheet.tsx', 'utf8');
const css = readFileSync('src/sheets/logs.css', 'utf8');

describe('The + sheet (h12-more, board 5)', () => {
  it('gives every entry a drawing and a label', () => {
    expect(src).toMatch(/<svg viewBox="0 0 96 96" aria-hidden="true">\{children\}<\/svg>\s*<b>\{name\}<\/b>/);
    expect(src).toMatch(/<svg viewBox="0 0 44 44" aria-hidden="true">\{children\}<\/svg>\s*<span><b>\{name\}<\/b>/);
    for (const label of ['Night out', 'Drinks', 'Free meal']) expect(src).toContain(`<Coin name="${label}"`);
    for (const label of ['Check-in', 'Waist', 'Weight', 'Morning log']) expect(src).toContain(`<Row name="${label}"`);
    expect(src).toMatch(/How the day is[\s\S]*LANTERN\[s\.id\]/);
  });

  it('gives each of the three places its own look', () => {
    for (const k of ['eat', 'body', 'day']) expect(css).toMatch(new RegExp(`\\.tlg-grp\\.${k} \\{[^}]*(border|background)`));
  });

  it('keeps every row at least 44 px, and rests the lanterns under reduced motion', () => {
    expect(css).toMatch(/\.tlg-brow \{[^}]*min-height: 62px/);
    expect(css).toMatch(/\.tlg-lanterns button \{[^}]*min-height: 96px/);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.tlg-sway/);
  });

  it('renders with no data: each row still has words when nothing is logged', () => {
    expect(src).toContain("'None today'");
    expect(src).toContain('>Due</em>');
    expect(src).toContain("'Not logged'");
    expect(src).toContain("'Relaxed, tucked, slouched, shoulders'");
  });
});
