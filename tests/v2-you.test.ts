import { describe, expect, it } from 'vitest';
import { checkInDue, checkInDueDate } from '../src/domain/checkinSchedule';
import { experimentResult } from '../src/domain/experiments';
import { heatmapLevel } from '../src/domain/heatmap';

describe('heatmap', () => {
  it('levels against the target, not logged is null', () => {
    expect(heatmapLevel('steps', undefined, 10000)).toBeNull();
    expect(heatmapLevel('steps', 3000, 10000)).toBe(1);
    expect(heatmapLevel('steps', 7000, 10000)).toBe(2);
    expect(heatmapLevel('steps', 9000, 10000)).toBe(3);
    expect(heatmapLevel('steps', 12000, 10000)).toBe(4);
    expect(heatmapLevel('readiness', 82)).toBe(4);
    expect(heatmapLevel('form', 3)).toBe(2);
  });
});

describe('experiments', () => {
  it('experiment needs ≥10 days each side', () => {
    const ten = Array.from({ length: 10 }, (_, i) => 400 + i);
    expect(experimentResult(ten.slice(0, 9), ten)).toBeUndefined();
    expect(experimentResult(ten, ten.slice(0, 9))).toBeUndefined();
    const r = experimentResult(ten, ten.map((v) => v + 40))!;
    expect(r.change).toBe(40);
    expect(r.verdict).toBe('up');
    expect(experimentResult(ten, ten)!.verdict).toBe('same');
  });
});

describe('check-in schedule: 28 days after the last one', () => {
  const created = new Date('2026-09-01T09:00:00').getTime();
  it('is due 28 days after the last check-in, not before', () => {
    expect(checkInDueDate('2026-10-03', created)).toBe('2026-10-31');
    expect(checkInDue('2026-10-30', '2026-10-03', created)).toBe(false);
    expect(checkInDue('2026-10-31', '2026-10-03', created)).toBe(true);
  });
  it('stays due until a new one is saved', () => {
    expect(checkInDue('2026-12-20', '2026-10-03', created)).toBe(true);
    expect(checkInDue('2026-12-20', '2026-12-18', created)).toBe(false);
  });
  it('ignores the calendar month: the 1st of a month changes nothing', () => {
    expect(checkInDue('2026-11-02', '2026-10-20', created)).toBe(false);
  });
  it('with none yet, is due 3 days after the app was started', () => {
    expect(checkInDueDate(undefined, created)).toBe('2026-09-04');
    expect(checkInDue('2026-09-03', undefined, created)).toBe(false);
    expect(checkInDue('2026-09-04', undefined, created)).toBe(true);
  });
});
