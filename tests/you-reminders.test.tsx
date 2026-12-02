import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dueItems } from '../src/domain/dueLines';
import { defaultSettings } from '../src/db/actions';
import { DueLines } from '../src/screens/you/DueLines';
import type { Day } from '../src/domain/types';

const TODAY = '2026-12-03';
const settings = { ...defaultSettings(), createdAt: new Date('2026-01-01T12:00:00').getTime(), backup: { nudgeDays: 7, lastQuick: new Date('2026-12-03T08:00:00').getTime() } };
const days: Day[] = [{ date: '2026-12-01', steps: 5000 } as Day];
const items = (extra: { lastCheckIn?: string; bridgeMeals?: number }) => dueItems({ today: TODAY, settings, days, storySeenWeek: '2026-11-23', ...extra });
const render = (extra: { lastCheckIn?: string; bridgeMeals?: number }) => renderToStaticMarkup(<DueLines items={items(extra)} today={TODAY} onBridge={() => {}} />);

describe('You shows the reminders', () => {
  it('shows "Your check-in is due" once 28 days have passed since the last one', () => {
    expect(render({ lastCheckIn: '2026-11-05' })).toContain('Your check-in is due');
    expect(render({ lastCheckIn: '2026-11-06' })).not.toContain('Your check-in is due');
  });
  it('shows "N Bevel meals to check" with a Review action', () => {
    const html = render({ lastCheckIn: '2026-12-01', bridgeMeals: 10 });
    expect(html).toContain('10 Bevel meals to check');
    expect(html).toContain('Review');
  });
  it('shows both, the check-in first', () => {
    const html = render({ lastCheckIn: '2026-10-01', bridgeMeals: 3 });
    expect(html.indexOf('Your check-in is due')).toBeGreaterThan(-1);
    expect(html.indexOf('3 Bevel meals to check')).toBeGreaterThan(html.indexOf('Your check-in is due'));
  });
  it('shows no Bevel line when none are waiting', () => {
    expect(render({ lastCheckIn: '2026-12-01', bridgeMeals: 0 })).not.toContain('Bevel');
  });
});

import { readFileSync } from 'node:fs';
describe('You wiring', () => {
  const src = readFileSync('src/screens/You.tsx', 'utf8');
  it('no longer filters the check-in line out, and opens the Bevel review sheet', () => {
    expect(src).not.toMatch(/id !== 'checkin'/);
    expect(src).toContain('reviewBridgeMeals');
    expect(src).toContain('<BridgeSyncSheet');
  });
});
