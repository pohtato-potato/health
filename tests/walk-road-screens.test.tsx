import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StretchEndView } from '../src/screens/walk/StretchEndView';
import { StretchView } from '../src/screens/walk/StretchView';
import { STOPS, STRETCHES } from '../src/walk/content';
import { stopLine } from '../src/walk/page';

const chambal = STOPS.find((s) => s.id === 'chambal')!;

describe('stretch pages on screen', () => {
  it('writes the stop line as its kind and name', () => {
    expect(stopLine(chambal)).toEqual({ kind: 'stop', text: 'River · The Chambal', open: '/stop?id=chambal' });
  });

  it('shows the whole stretch page with its sources', () => {
    const s = STRETCHES[0];
    const html = renderToStaticMarkup(<StretchView stretch={s} onBack={() => {}} />);
    for (const p of s.page) expect(html).toContain(p.slice(0, 40).replace(/’/g, '’'));
    expect(html).toContain(s.deeper!.title);
    expect(html).toContain('Sources');
  });

  it('marks a stretch done and names the next', () => {
    const html = renderToStaticMarkup(<StretchEndView done={STRETCHES[0]} next={STRETCHES[1]} onRead={() => {}} onClose={() => {}} />);
    expect(html).toContain('Bandit Country');
    expect(html).toContain('done');
    expect(html).toContain('Next: The Scindias’ Road');
  });

});
