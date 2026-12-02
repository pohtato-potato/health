import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExtraReadings } from '../src/screens/checkin/Parts';

const noop = () => {};
const props = { values: {}, last: {}, onChange: noop };

describe('the check-in asks for arms, the hang and chin-ups', () => {
  it('shows all four optional fields with plain guidance', () => {
    const html = renderToStaticMarkup(<ExtraReadings {...props} />);
    for (const l of ['Arm, left', 'Arm, right', 'Dead hang', 'Chin-ups']) expect(html).toContain(l);
    expect(html).toContain('Flexed, at the widest point');
    expect(html).toContain('Optional');
  });
  it('hints last time’s numbers', () => {
    const html = renderToStaticMarkup(<ExtraReadings {...props} last={{ armL: 13.5, hangSeconds: 42, chinUps: 4 }} />);
    expect(html).toContain('placeholder="13.5"');
    expect(html).toContain('placeholder="42"');
    expect(html).toContain('placeholder="4"');
    expect(html).toContain('Last time');
  });
  it('leaves empty fields empty rather than prefilling them', () => {
    const html = renderToStaticMarkup(<ExtraReadings {...props} />);
    expect(html).not.toMatch(/value="\d/);
  });
});
