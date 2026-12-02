import { describe, expect, it } from 'vitest';
import { mergeWaist, storyWaist, waistDue, waistToCome } from '../src/domain/waistDue';

// 2026-11-30 is a Monday; 2026-12-06 is the Sunday that closes that week.
const reading = (date: string, over: { waistStanding?: number; waistRelaxed?: number; waistSlouched?: number; shoulders?: number } = { waistStanding: 34 }) => ({ id: date, date, at: 1, ...over });

describe('waistDue: Monday, until a reading lands in that Monday to Sunday week', () => {
  it('is due on the Monday with no reading', () => {
    expect(waistDue('2026-11-30', [])).toBe(true);
  });
  it('stays due Tuesday to Sunday of that week', () => {
    for (const d of ['2026-12-01', '2026-12-03', '2026-12-06']) expect(waistDue(d, [reading('2026-11-23')])).toBe(true);
  });
  it('a tucked reading in the week clears it, from the day it is saved to the Sunday', () => {
    const ms = [reading('2026-12-02')];
    expect(waistDue('2026-12-02', ms)).toBe(false);
    expect(waistDue('2026-12-06', ms)).toBe(false);
  });
  it('a relaxed reading clears it too', () => {
    expect(waistDue('2026-11-30', [reading('2026-11-30', { waistRelaxed: 36 })])).toBe(false);
  });
  it('a reading the Sunday before does not clear the new week, and next Monday it is due again', () => {
    expect(waistDue('2026-11-30', [reading('2026-11-29')])).toBe(true);
    expect(waistDue('2026-12-07', [reading('2026-12-02')])).toBe(true);
  });
  it('a slouched-only or shoulders-only reading is not a waist reading', () => {
    expect(waistDue('2026-11-30', [reading('2026-11-30', { waistSlouched: 37, shoulders: 46 })])).toBe(true);
  });
});

describe('waistToCome: the Today row', () => {
  const base = { today: '2026-11-30', measurements: [], morningDone: true, momentKind: 'glance' };
  it('shows on a Monday once the morning log is saved and the waist is still due', () => {
    expect(waistToCome(base)).toBe(true);
  });
  it('waits inside the morning log while that is still open', () => {
    expect(waistToCome({ ...base, morningDone: false })).toBe(false);
  });
  it('is gone once the waist is in', () => {
    expect(waistToCome({ ...base, measurements: [reading('2026-11-30')] })).toBe(false);
  });
  it('stays quiet on a rest day or a closed day', () => {
    expect(waistToCome({ ...base, momentKind: 'rest' })).toBe(false);
    expect(waistToCome({ ...base, momentKind: 'closed' })).toBe(false);
  });
});

describe('storyWaist: the story for week W counts W and the Monday after it', () => {
  const W = '2026-11-23'; // Monday 23 Nov to Sunday 29 Nov; the Monday after is the 30th.
  it('a reading inside the week is this week', () => {
    expect(storyWaist(W, [reading('2026-11-25')]).thisWeek?.date).toBe('2026-11-25');
  });
  it('a reading on the Monday after closes the week that just ended', () => {
    expect(storyWaist(W, [reading('2026-11-30')]).thisWeek?.date).toBe('2026-11-30');
  });
  it('a reading on the Tuesday after does not', () => {
    expect(storyWaist(W, [reading('2026-12-01')]).thisWeek).toBeUndefined();
  });
  it('last time is the latest reading before the week, never one inside the window', () => {
    const s = storyWaist(W, [reading('2026-11-16', { waistStanding: 35 }), reading('2026-11-25', { waistStanding: 34.5 }), reading('2026-11-30', { waistStanding: 34 })]);
    expect(s.before?.date).toBe('2026-11-16');
    expect(s.thisWeek?.waistStanding).toBe(34);
  });
  it('a Monday reading also satisfies the new week due rule', () => {
    const ms = [reading('2026-11-30')];
    expect(storyWaist(W, ms).thisWeek).toBeDefined();
    expect(waistDue('2026-11-30', ms)).toBe(false);
  });
});

describe('mergeWaist: a morning-log reading joins that day measurement', () => {
  it('makes a new measurement dated the day when there is none', () => {
    expect(mergeWaist([], '2026-11-30', { waistStanding: 34, waistRelaxed: 36 }, 5, 'new')).toEqual({ id: 'new', date: '2026-11-30', at: 5, waistStanding: 34, waistRelaxed: 36 });
  });
  it('merges into the same-day measurement and keeps its other fields', () => {
    const out = mergeWaist([{ id: 'a', date: '2026-11-30', at: 1, shoulders: 46 }, { id: 'b', date: '2026-11-29', at: 1, waistStanding: 35 }], '2026-11-30', { waistRelaxed: 36 }, 9, 'x');
    expect(out).toEqual({ id: 'a', date: '2026-11-30', at: 9, shoulders: 46, waistRelaxed: 36 });
  });
  it('leaves out a field that was not entered', () => {
    expect('waistRelaxed' in mergeWaist([], '2026-11-30', { waistStanding: 34 }, 1, 'n')).toBe(false);
  });
});
