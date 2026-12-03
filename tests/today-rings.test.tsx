import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RingsNumbers, type RingRow } from '../src/screens/today/RingsNumbers';

const rows = (stepsKnown = true): RingRow[] => [
  { key: 'kcal', name: 'Calories', value: '1,640', unit: 'kcal', target: '1,840–2,190', ink: 'var(--kcal)', known: true, progress: 0.5 },
  { key: 'protein', name: 'Protein', value: '98', unit: 'g', target: 'of 130 g', ink: 'var(--protein)', known: true, progress: 0.5 },
  { key: 'steps', name: 'Steps', value: stepsKnown ? '7,310' : '—', unit: 'steps', target: 'of 10,000', ink: 'var(--steps)', known: stepsKnown, progress: 0.5 },
];
const render = (r: RingRow[]) => renderToStaticMarkup(<RingsNumbers rows={r} rings={<svg />} closed={0} onLogFood={() => {}} onSaveSteps={() => {}} showCopyHint={false} />);

describe('RingsNumbers', () => {
  // Art-led redesign (spec 3): the numbers are a 2 x 2 grid on the painting (name, figure in its ink, "of target"), no bars.
  it('at rest shows each name, number and unit, and the target only when the row gives its short "of" line', () => {
    const html = render(rows());
    for (const t of ['Calories', '1,640', 'kcal', '98', '>g<', '7,310', 'steps']) expect(html).toContain(t);
    expect(html).not.toContain('of 130');
    expect(html).not.toContain('td-bar');
    expect(html).not.toContain('td-num-ok');
    const withOf = render(rows().map((r) => (r.key === 'protein' ? { ...r, of: 'of 130 g' } : r)));
    expect(withOf).toContain('<span class="td-num-of">of 130 g</span>');
  });
  it('says "N of 4 closed" under the rings, and "closed" beside a name once its goal is met', () => {
    expect(render(rows())).toContain('<p class="td-count">0 of 4 closed</p>');
    const done = renderToStaticMarkup(<RingsNumbers rows={rows().map((r) => (r.key === 'kcal' ? { ...r, done: true } : r))} rings={<svg />} closed={1} count="1 of 4 closed" onLogFood={() => {}} onSaveSteps={() => {}} showCopyHint={false} />);
    expect(done).toContain('<i class="td-num-ok"> closed</i>');
    expect(done).toContain('1 of 4 closed');
  });
  it('shows steps not logged as "—", never 0', () => {
    const html = render(rows(false));
    expect(html).toContain('—');
    expect(html).not.toMatch(/>0<\/b>/);
  });
  it('makes each number a button labelled with the ring, value and unit', () => {
    const html = render(rows());
    expect(html).toContain('aria-label="Calories 1,640 kcal. Show target"');
    expect(html).toContain('aria-label="Steps 7,310 steps. Show target"');
    expect((html.match(/class="td-num"/g) ?? []).length).toBe(3);
  });
  it('sits in the rings slot', () => {
    expect(render(rows())).toContain('data-section="rings"');
  });
});
