import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryCard, memoryDates } from '../../src/screens/OnThisDay';

// Invented numbers.
const card = (over: Partial<Parameters<typeof MemoryCard>[0]> = {}) =>
  renderToStaticMarkup(
    <MemoryCard
      when="Three months ago, on 19 Aug."
      dateLabel="Wed 19 Aug"
      line="6,000 steps, Session A."
      rows={[{ name: 'Weight', then: '80.0', now: '78.5 kg' }, { name: 'Steps', then: '6,000', now: '9,000' }]}
      extras={['Win: walked to work']}
      open={false}
      onToggle={() => {}}
      {...over}
    />,
  );

describe('On this day (h10-onthis)', () => {
  it('says when, and puts the day’s line in text on the snapshot', () => {
    const html = card();
    expect(html).toMatch(/<h2 class="td-panel-title"[^>]*>On this day<\/h2><span class="td-pchip">Three months ago<\/span>/);
    expect(html).toMatch(/<span class="otd-date">Wed 19 Aug<\/span><p class="otd-line">6,000 steps, Session A.<\/p>/);
  });

  // Art-led redesign (spec 3): the taped snapshot is now a postcard, a framed walk painting with the day's figure.
  it('is a postcard of the walk painting from that day, with the steps as a big figure', () => {
    const html = card({ painting: 'walk-plains-day', figure: '6,000', place: 'Haryana' });
    expect(html).toContain('class="frame td-otd"');
    expect(html).toContain('src="/art/walk/walk-plains-day.webp');
    expect(html).toMatch(/<b class="fig huge tn">6,000<\/b><span class="otd-where">steps, in Haryana<\/span>/);
    expect(card()).not.toContain('otd-tape');
  });

  it('sets that day’s numbers against today’s, with "now" in words', () => {
    const html = card();
    expect(html).toMatch(/<dt>Weight<\/dt><dd><span class="otd-then tn">80.0<\/span>/);
    expect(html).toContain('78.5 kg');
    expect(html).toContain(', now');
  });

  it('opens more as a button, at least 44 px', () => {
    expect(card()).toMatch(/<button type="button" class="otd-more" aria-expanded="false">Remember more<\/button>/);
    expect(card({ open: true })).toContain('Win: walked to work');
    const css = readFileSync('src/styles/today.css', 'utf8');
    expect(css).toMatch(/\.otd-more \{[^}]*min-height: 44px/);
  });

  it('drops in once; no reduced-motion variant', () => {
    const css = readFileSync('src/styles/today.css', 'utf8');
    const rule = css.slice(css.indexOf('.otd-snap {'));
    expect(rule.slice(0, rule.indexOf('}'))).not.toMatch(/infinite/);
    expect(css).not.toContain('prefers-reduced-motion'); // no reduced-motion variants (PRODUCT.md)
  });

  it('renders only on a memory date: the card returns nothing otherwise, and shows on Home', () => {
    const src = readFileSync('src/screens/OnThisDay.tsx', 'utf8');
    expect(src).toMatch(/if \(!pick \|\| hidden\) return null;/);
    expect(readFileSync('src/screens/Today.tsx', 'utf8')).toContain('<OnThisDayCard />');
    expect(memoryDates('2026-03-31').map((m) => m.date)).toEqual(['2025-03-31', '2025-12-31']);
  });

  it('sits in Home’s panel style with a Close button in its header', () => {
    const html = card({ onHide: () => {} });
    expect(html).toMatch(/<section class="td-panel otd"/);
    expect(html).toMatch(/<header class="td-panel-bar">[\s\S]*<button type="button" class="otd-close">[\s\S]*Close<\/button><\/header>/);
    expect(card()).not.toContain('otd-close');
    expect(readFileSync('src/styles/today.css', 'utf8')).toMatch(/\.otd-close \{[^}]*min-height: 44px/);
  });

  it('renders with no data: no rows and no extras still says the day', () => {
    const html = card({ rows: [], extras: [], line: 'A quiet day, logged all the same.' });
    expect(html).toContain('A quiet day, logged all the same.');
    expect(html).not.toContain('otd-rows');
    expect(html).not.toContain('otd-more');
  });
});
