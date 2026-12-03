import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LogBuckets, MealsPanel, type Buckets } from '../../src/screens/today/LogBelow';

const noop = () => {};
const on = { food: noop, morning: noop, checklist: noop, steps: noop, session: noop, more: noop };
// Invented numbers.
const full: Buckets = {
  food: { kcal: 1240, aim: 1900 },
  morning: { at: new Date(2026, 0, 2, 7, 12).getTime() },
  checklist: { done: 2, of: 4 },
  steps: { n: 6420, of: 10000 },
  session: { name: 'Session B', done: false, id: 'B' },
};
const log = (b: Buckets) => renderToStaticMarkup(<LogBuckets b={b} on={on} />);

describe('Logging, each bucket its own fill (h12-log)', () => {
  // Art-led redesign (spec 3): four tiles with big figures (Food, Steps, Checklist, Morning), in that order; the session
  // is the Up next slab, not a fifth tile, and the little pictures in each tile are gone.
  it('gives the four tiles in order, each its own style, and the session its own slab', () => {
    const html = log(full);
    const at = ['k-food', 'k-steps', 'k-check', 'k-morning'].map((k) => html.indexOf(`td-bk ${k}`));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // Close the day is the moon button at the end of the page, not a tile (owner, 19 Nov).
    expect(html).not.toContain('k-close');
    expect(html).not.toContain('k-session');
    expect(html).not.toContain('td-bk-scn');
    expect(html).toContain('class="td-upnext"');
  });

  it('puts each bucket’s number in words', () => {
    const html = log(full);
    expect(html).toContain('1,240</b><small>of 1,900 kcal</small>');
    expect(html).toContain('7:12 am</b><small>logged</small>');
    expect(html).toContain('2</b><small>of 4 ticked</small>');
    expect(html).toContain('6,420</b><small>of 10k</small>');
  });

  it('shows each figure big, in Big Shoulders', () => {
    const html = log(full);
    expect((html.match(/<b class="fig tn">/g) ?? []).length).toBe(4);
  });

  it('opens More under the tiles', () => {
    expect(log(full)).toMatch(/class="td-more"><span>More: drinks, night out, free meal, waist, status, check-in<\/span>/);
  });

  it('shows the meals panel with the day’s totals in its chip', () => {
    const html = renderToStaticMarkup(<MealsPanel meals={[{ meal: 'breakfast', kcal: 510, protein: 24, canRepeat: false }, { meal: 'dinner', canRepeat: false }]} kcalAim={1800} proteinAim={120} onOpen={noop} onRepeat={noop} />);
    expect(html).toContain('<b class="fig tn kc">510</b> kcal · <b class="fig tn pr">24</b> g');
    expect(html).toContain('id="td-panel-meals"');
  });

  it('renders with no data: dashes, no pills, no prints, no session', () => {
    const html = log({ food: { kcal: 0, aim: 1900 }, morning: {}, checklist: { done: 0, of: 0 }, steps: { of: 10000 } });
    expect(html).toContain('—</b><small>not yet</small>');
    expect(html).toContain('—</b><small>of 10k</small>');
    expect(html).not.toContain('td-upnext');
  });
});
