import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { PARTIAL } from '../src/screens/close/DayCard';
import { Stepper } from '../src/screens/train/Log';
import { keep, loadKept } from '../src/sheets/kept';
import { walkDays } from '../src/walk/map/model';

describe('health check, 25 December', () => {
  it("a stepper's words belong to its number box, never to a button", () => {
    const html = renderToStaticMarkup(<Stepper label="Load in kg" less="Less load" more="More load" value="17" mode="decimal" onBump={() => {}} onType={() => {}} />);
    const label = html.match(/<label for="([^"]+)">Load in kg<\/label>/);
    expect(label).not.toBeNull();
    expect(html).toContain(`<input id="${label![1]}"`);
  });

  it('the walk knows a day with no steps logged from a day of no steps', () => {
    const w = walkDays([{ date: '2026-12-01', steps: 0 }, { date: '2026-12-02', steps: 5000 }, { date: '2026-12-03' }], '2026-12-01', '2026-12-03');
    expect(w.logged).toEqual([true, true, false]);
    // Steps saved for a later day count on today's piece, so today has some.
    expect(walkDays([{ date: '2026-12-05', steps: 900 }], '2026-12-01', '2026-12-03').logged).toEqual([false, false, true]);
  });

  it('a partial day has a name of its own, outside the graded ones', () => {
    expect(PARTIAL.name).toBe('Partial');
  });

  describe('drinks left on the bar', () => {
    beforeEach(() => {
      const m = new Map<string, string>();
      (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) };
    });
    const poured = { date: '2026-12-24', counts: { whisky: 2 } };
    it('are there on return, with the day they were for', () => {
      keep('drinks', '2026-12-25', poured);
      expect(loadKept('drinks', '2026-12-25')).toEqual(poured);
      expect(loadKept('drinks', '2026-12-25', '2026-12-24')).toEqual(poured);
    });
    it('never turn up on another day, or the day after', () => {
      keep('drinks', '2026-12-25', poured);
      expect(loadKept('drinks', '2026-12-25', '2026-12-20')).toBeUndefined();
      expect(loadKept('drinks', '2026-12-26')).toBeUndefined();
    });
    it('are gone once logged or cleared', () => {
      keep('drinks', '2026-12-25', poured);
      keep('drinks', '2026-12-25');
      expect(loadKept('drinks', '2026-12-25')).toBeUndefined();
    });
  });
});
