import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryCard, memoryDates } from '../../src/screens/OnThisDay';

// Invented numbers.
const card = (over: Partial<Parameters<typeof MemoryCard>[0]> = {}) =>
  renderToStaticMarkup(
    <MemoryCard when="Three months ago, Wed 19 Aug" figure="6,000" line="steps in Haryana, and Session A." then="80.0" now="78.5" extras={['Win: walked to work']} open={false} onToggle={() => {}} onHide={() => {}} {...over} />,
  );

describe('On this day (design board 5)', () => {
  it('says when, with that day’s steps as the big figure and the day in words', () => {
    const html = card();
    expect(html).toContain('<h2>On this day</h2>');
    expect(html).toMatch(/<small>Three months ago, Wed 19 Aug<\/small><b class="big">6,000<\/b><p>steps in Haryana, and Session A.<\/p>/);
  });

  it('sets that day’s weight against now, in words', () => {
    expect(card()).toMatch(/80.0 kg then, <b[^>]*>78.5 kg<\/b> now/);
    expect(card({ then: undefined })).not.toContain('kg then');
  });

  it('opens more as a button, and can be put away', () => {
    expect(card()).toMatch(/aria-expanded="false">Remember more<\/button>/);
    expect(card()).not.toContain('Put it away');
    expect(card({ open: true })).toContain('Win: walked to work');
    expect(card({ open: true })).toContain('Put it away');
    expect(card({ extras: [] })).toContain('Put it away');
  });

  it('renders only on a memory date: the card returns nothing otherwise, and shows on Today', () => {
    expect(readFileSync('src/screens/OnThisDay.tsx', 'utf8')).toMatch(/if \(!pick \|\| hidden\) return null;/);
    expect(readFileSync('src/screens/Today.tsx', 'utf8')).toContain('<OnThisDayCard />');
    expect(memoryDates('2026-03-31').map((m) => m.date)).toEqual(['2025-03-31', '2025-12-31']);
  });

  it('a day without steps still says something', () => {
    const html = card({ figure: undefined, line: 'A quiet day, logged all the same.', extras: [] });
    expect(html).toContain('A quiet day, logged all the same.');
    expect(html).not.toContain('class="big"');
  });
});
