import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MorningWaist } from '../src/sheets/MorningWaist';
import { WaistRow } from '../src/screens/today/WaistRow';
import { waistDue, waistToCome } from '../src/domain/waistDue';

const noop = () => {};

describe('on a Monday the waist actually shows', () => {
  const monday = '2026-11-30';
  it('the morning log shows the waist block with both fields and the guidance line', () => {
    expect(waistDue(monday, [])).toBe(true);
    const html = renderToStaticMarkup(<MorningWaist tucked={undefined} relaxed={undefined} lastTucked={34} lastRelaxed={36} onTucked={noop} onRelaxed={noop} />);
    expect(html).toContain('Waist');
    expect(html).toContain('At the navel, after the loo, before food.');
    expect(html).toContain('Tucked');
    expect(html).toContain('Relaxed');
    expect(html).toContain('placeholder="34"');
    expect(html).toContain('placeholder="36"');
    expect(html).toContain('aria-label="Waist, tucked, in inches"');
    expect(html).toContain('aria-label="Waist, relaxed, in inches"');
  });

  it('with no earlier reading the fields still show, with a plain placeholder', () => {
    const html = renderToStaticMarkup(<MorningWaist tucked={undefined} relaxed={undefined} onTucked={noop} onRelaxed={noop} />);
    expect(html).toContain('placeholder="inches"');
  });

  it('Today shows "Waist to come · Add it" once the morning log is saved', () => {
    expect(waistToCome({ today: monday, measurements: [], morningDone: true, momentKind: 'glance' })).toBe(true);
    const html = renderToStaticMarkup(<WaistRow onAdd={noop} />);
    expect(html).toContain('Waist to come');
    expect(html).toContain('td-weighrow');
    expect(html).toMatch(/<button[^>]*>Add it<\/button>/);
  });
});

import { readFileSync } from 'node:fs';
describe('the prompts are wired into the screens', () => {
  const today = readFileSync('src/screens/Today.tsx', 'utf8');
  const morning = readFileSync('src/sheets/MorningLog.tsx', 'utf8');
  it('Today feeds the check-in rule to the Next card, opens /checkin, and mounts the waist row', () => {
    expect(today).toContain('checkInDue: checkInDue(');
    expect(today).toContain("openCheckIn: () => go('/checkin')");
    expect(today).toContain('<WaistRow');
  });
  it('the morning log mounts the waist block on due days and saves it', () => {
    expect(morning).toContain('waistDue(');
    expect(morning).toContain('<MorningWaist');
    expect(morning).toContain('saveWaistReading(');
  });
});
