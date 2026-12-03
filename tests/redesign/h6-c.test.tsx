import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayLayout } from '../../src/screens/today/TodayLayout';
import { TodayLine } from '../../src/screens/today/TodayLine';
import { RingsNumbers, type RingRow } from '../../src/screens/today/RingsNumbers';

const slot = (name: string) => <div data-section={name}>{name}</div>;
const noop = () => {};
const rows: RingRow[] = [
  { key: 'kcal', name: 'Calories', value: '1,200', unit: 'kcal', target: '', ink: '#f95', known: true, progress: 0.6 },
  { key: 'protein', name: 'Protein', value: '70', unit: 'g', target: '', ink: '#b9f', known: true, progress: 0.5 },
  { key: 'steps', name: 'Steps', value: '—', unit: '', target: '', ink: '#5e9', known: false, progress: 0 },
  { key: 'sleep', name: 'Sleep', value: '7 h 05', unit: '', target: '', ink: '#7cf', known: true, progress: 1.3, done: true },
];

// Art-led redesign (spec 3): the day panel, the Next panel's bar and the aurora are gone. The painting leads with the rings
// and the four numbers in it; below it, one plain ground.
describe('Home C, now the art-led Today (h6-c)', () => {
  const page = () =>
    renderToStaticMarkup(
      <TodayLayout walk={slot('walk')} line={slot('line')} rings={slot('rings')} moment={slot('moment')} next={slot('next')} log={slot('log')} handle={slot('handle')} />,
    );

  it('puts the heading and the rings in the painting, then the moment, in that order', () => {
    const html = page();
    expect(html).toContain('class="scene scrim td-scene"');
    expect(html.indexOf('data-section="line"')).toBeGreaterThan(html.indexOf('class="scene'));
    expect(html.indexOf('data-section="moment"')).toBeGreaterThan(html.indexOf('data-section="rings"'));
    const order = [...html.matchAll(/data-section="(\w+)"/g)].map((m) => m[1]);
    expect(order).toEqual(['walk', 'line', 'rings', 'moment', 'next', 'log', 'handle']);
    expect(html).not.toContain('td-panel-title');
  });

  it('grades the painting by how many rings are closed', () => {
    const html = renderToStaticMarkup(<TodayLayout scene={{ painting: 'walk-plains-day', grade: 'saturate(0.6) brightness(0.9)', closed: 1 }} line={null} rings={null} moment={null} next={null} log={null} handle={null} />);
    expect(html).toContain('--scene-grade:saturate(0.6) brightness(0.9)');
    expect(html).toContain('data-closed="1"');
  });

  it('draws no aurora: one plain ground', () => {
    expect(page()).not.toContain('td-aur');
  });

  it('gives each ring a named figure in its ink with its "of target"', () => {
    const html = renderToStaticMarkup(<RingsNumbers rows={rows.map((r) => ({ ...r, of: `of ${r.name}` }))} rings={null} closed={1} onLogFood={noop} onSaveSteps={noop} showCopyHint={false} />);
    expect(html).toContain('Calories');
    expect(html).toContain('--c:#f95');
    expect(html).toContain('<span class="td-num-of">of Calories</span>');
    expect(html).toContain('<b class="fig tn">');
    expect(html).toContain('aria-label="Calories 1,200 kcal. Show target"');
  });

  it('renders with no data: a dash, not 0', () => {
    const html = renderToStaticMarkup(<RingsNumbers rows={rows} rings={null} closed={0} onLogFood={noop} onSaveSteps={noop} showCopyHint={false} />);
    expect(html).toMatch(/Steps<\/span><span class="td-num-top"><b class="fig tn">—<\/b><\/span>/);
  });

  it('makes the page heading the level-one heading when asked', () => {
    expect(renderToStaticMarkup(<TodayLine head="Today" level={1} text="" kind="glance" clock="9:05" />)).toContain('<h1 class="td-head">Today</h1>');
  });
});
