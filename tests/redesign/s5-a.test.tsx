import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NightDial, dialAngle, minutesAt, nudge } from '../../src/ui/NightDial';

const noop = () => {};
// Invented times: lights out 0:50, woke 8:10.
const dial = (asleep?: number, woke?: number) => renderToStaticMarkup(<NightDial asleep={asleep} woke={woke} hintAsleep={23 * 60} hintWoke={7 * 60} onAsleep={noop} onWoke={noop} />);

describe('Sleep: the night ring (board 5 morning)', () => {
  it('makes both handles labelled controls that say their time as text', () => {
    const html = dial(50, 490);
    expect(html).toMatch(/role="slider"[^>]*aria-label="Asleep"[^>]*aria-valuetext="12:50 am"/);
    expect(html).toMatch(/role="slider"[^>]*aria-label="Awake"[^>]*aria-valuetext="8:10 am"/);
  });

  it('writes the hours asleep in the middle, and each time under the dial', () => {
    const html = dial(50, 490);
    expect(html).toContain('7h 20m');
    expect(html).toContain('Your first night here');
    expect(html).toMatch(/Asleep<\/span><b[^>]*>12:50 am<\/b>/);
    expect(html).toMatch(/Awake<\/span><b[^>]*>8:10 am<\/b>/);
  });

  it('nudges each time by five minutes with labelled buttons', () => {
    const html = dial(50, 490);
    for (const l of ['Asleep 5 minutes earlier', 'Asleep 5 minutes later', 'Awake 5 minutes earlier', 'Awake 5 minutes later']) expect(html).toContain(`aria-label="${l}"`);
    expect(nudge(5, -10)).toBe(1435);
    expect(nudge(1435, 10)).toBe(5);
  });

  it('runs the day round the dial from midnight at the top', () => {
    expect(dialAngle(0)).toBe(0);
    expect(dialAngle(6 * 60)).toBe(90);
    expect(minutesAt(110, 10, 110, 110)).toBe(0);
    expect(minutesAt(210, 110, 110, 110)).toBe(360);
    expect(minutesAt(110, 210, 110, 110)).toBe(720);
  });

  it('renders with no data: a dash in the middle and for each time, handles at last night', () => {
    const html = dial();
    expect(html).not.toMatch(/\dh \d/);
    expect(html).toMatch(/Asleep<\/span><b[^>]*>—<\/b>/);
    expect(html).toMatch(/aria-label="Asleep"[^>]*aria-valuetext="not set"/);
  });
});
