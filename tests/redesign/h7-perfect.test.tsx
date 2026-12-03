import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayLayout } from '../../src/screens/today/TodayLayout';
import { DrawerHandle } from '../../src/screens/today/TodayDrawer';
import { MomentCard } from '../../src/screens/today/MomentCard';

const layout = (perfect: boolean) =>
  renderToStaticMarkup(<TodayLayout glow={perfect} walk={null} line={null} rings={<div className="td-ringfig" />} moment={null} next={null} log={null} handle={null} />);
const noop = () => {};

describe('A perfect day, without gold (h7-perfect)', () => {
  // Art-led redesign: the day panel is gone (the rings sit in the painting); a perfect day settles to the page's small gold glow.
  it('sets the glow class on the page when all the rings closed', () => {
    expect(layout(true)).toMatch(/class="page td-page k-page k-light today td-glow"/);
    expect(layout(false)).not.toContain('td-glow');
  });

  it('says it is all in, with no gold text', () => {
    const html = renderToStaticMarkup(<MomentCard kind="perfect" data={{ closedRings: 4, proteinGapG: 0, gapFoods: '', addLabel: '', stepsLeft: 0 }} actions={{ logMorning: noop, closeDay: noop, addGap: noop, typeSteps: noop }} />);
    expect(html).toContain('Everything is in');
    expect(html).toContain('Close the day for its card.');
    expect(html).not.toContain('goldtxt');
    const css = readFileSync('src/styles/today.css', 'utf8');
    expect(css.slice(css.lastIndexOf('.td-moment.gold .td-moment-title'))).toMatch(/^\.td-moment\.gold \.td-moment-title \{ color: var\(--k-cream/);
    const src = readFileSync('src/screens/Today.tsx', 'utf8');
    expect(src).not.toMatch(/gold=\{moment === 'perfect'\}/);
  });

  it('names the tier on the Close the day button', () => {
    expect(renderToStaticMarkup(<DrawerHandle closeLabel="Close the day · Plated" gold onCloseDay={noop} />)).toContain('Close the day · Plated');
  });

  it('sits still afterwards: no ambient animation on Today; no reduced-motion variant', () => {
    const css = readFileSync('src/styles/today.css', 'utf8');
    const art = readFileSync('src/styles/today-art.css', 'utf8');
    expect(css).not.toContain('td-breathe');
    expect(art).toMatch(/\.td-page \.lr-gold, \.td-page \.lr-gold-core \{ animation: none; \}/);
    expect(art).not.toContain('prefers-reduced-motion'); // no reduced-motion variants (PRODUCT.md)
  });

  it('renders with no data: no glow on an ordinary day', () => {
    const html = layout(false);
    expect(html).not.toContain('td-perfect');
    expect(html).not.toContain('td-twinkles');
  });
});
