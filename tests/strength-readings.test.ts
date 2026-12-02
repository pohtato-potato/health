import { describe, expect, it } from 'vitest';
import { fmtChange, latestWithChange, STRENGTH_READINGS } from '../src/domain/strengthReadings';
import { checkInRows } from '../src/domain/strengthReadings';

const m = (date: string, over: Record<string, number>, at = 1) => ({ id: date + at, date, at, ...over });

describe('latestWithChange: each reading, its latest value and the change since the previous one', () => {
  const ms = [m('2026-10-05', { armL: 13, hangSeconds: 30, chinUps: 2 }), m('2026-11-02', { armL: 13.5, armR: 14, hangSeconds: 42 }), m('2026-12-01', { waistStanding: 34 })];
  it('skips measurements that do not carry the field', () => {
    expect(latestWithChange(ms, 'armL')).toEqual({ value: 13.5, date: '2026-11-02', prev: { value: 13, date: '2026-10-05' }, delta: 0.5 });
  });
  it('a first reading has no change', () => {
    expect(latestWithChange(ms, 'armR')).toEqual({ value: 14, date: '2026-11-02' });
  });
  it('no reading at all is undefined', () => {
    expect(latestWithChange([], 'chinUps')).toBeUndefined();
  });
  it('a lower value gives a negative change; same-day readings order by when they were saved', () => {
    expect(latestWithChange([m('2026-11-02', { chinUps: 5 }), m('2026-12-01', { chinUps: 6 }, 1), m('2026-12-01', { chinUps: 4 }, 2)], 'chinUps')?.delta).toBe(-2);
  });
});

describe('fmtChange', () => {
  it('words the change with its unit', () => {
    expect(fmtChange(0.5, 'in')).toBe('+0.5 in');
    expect(fmtChange(-2, 's')).toBe('−2 s');
    expect(fmtChange(0, '')).toBe('no change');
    expect(fmtChange(1, '')).toBe('+1');
  });
});

describe('checkInRows: what Shape shows', () => {
  it('lists only the readings that exist, with their change since the previous', () => {
    const rows = checkInRows([m('2026-10-05', { hangSeconds: 30 }), m('2026-11-02', { hangSeconds: 42, chinUps: 4 })]);
    expect(rows).toEqual([
      { key: 'hangSeconds', label: 'Dead hang', value: '42 s', change: '+12 s since 5 Oct' },
      { key: 'chinUps', label: 'Chin-ups', value: '4', change: 'first reading' },
    ]);
    expect(STRENGTH_READINGS.map((r) => r.key)).toEqual(['armL', 'armR', 'hangSeconds', 'chinUps']);
  });
  it('is empty with no readings', () => expect(checkInRows([])).toEqual([]));
});
