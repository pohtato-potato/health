import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CheckInReadings } from '../src/screens/tracks/CheckInReadings';

const m = (date: string, over: Record<string, number>) => ({ id: date, date, at: 1, ...over });

describe('Shape shows the check-in readings', () => {
  it('shows each reading’s latest value and its change since the previous one', () => {
    const html = renderToStaticMarkup(<CheckInReadings measurements={[m('2026-11-02', { armL: 13, armR: 13.5, hangSeconds: 30, chinUps: 3 }), m('2026-12-01', { armL: 13.5, armR: 13.5, hangSeconds: 42, chinUps: 4 })]} />);
    expect(html).toContain('Arm, left');
    expect(html).toContain('13.5 in');
    expect(html).toContain('+0.5 in since 2 Nov');
    expect(html).toContain('no change since 2 Nov');
    expect(html).toContain('Dead hang');
    expect(html).toContain('42 s');
    expect(html).toContain('+12 s since 2 Nov');
    expect(html).toContain('Chin-ups');
    expect(html).toContain('+1 since 2 Nov');
  });
  it('says so when nothing has been entered yet', () => {
    const html = renderToStaticMarkup(<CheckInReadings measurements={[m('2026-12-01', { waistStanding: 34 })]} />);
    expect(html).toContain('Arms, the hang and chin-ups are entered at the check-in');
  });
});
