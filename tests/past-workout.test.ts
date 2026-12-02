import { describe, expect, it } from 'vitest';
import { editCardio, emptyCardio } from '../src/domain/cardio';
import { blankRows, pastDateOk, pastWorkoutOf } from '../src/domain/pastWorkout';

describe('the past-workout form', () => {
  const ex = (id: string, load: 'pair' | 'body' | 'stack', measure: 'reps' | 'seconds' = 'reps') => ({ id, order: '1', name: id, sets: 2, load, measure, reps: [8, 12] as [number, number] });
  it('allows today and 14 days back, nothing later or older', () => {
    expect(pastDateOk('2026-12-02', '2026-12-02')).toBe(true);
    expect(pastDateOk('2026-11-18', '2026-12-02')).toBe(true);
    expect(pastDateOk('2026-11-17', '2026-12-02')).toBe(false);
    expect(pastDateOk('2026-12-03', '2026-12-02')).toBe(false);
  });
  it('starts with the planned sets of the workout, blank', () => {
    expect(blankRows([ex('a', 'pair')])[0].sets).toHaveLength(2);
  });
  it('drops blank sets, keeps loads for loaded kit only, and says nothing when empty', () => {
    const base = { date: '2026-12-01', sessionId: 'G1', planName: 'P', place: 'gym' as const, cardio: [] };
    expect(pastWorkoutOf({ ...base, rows: blankRows([ex('a', 'pair')]) })).toBeUndefined();
    const w = pastWorkoutOf(
      {
        ...base,
        rows: [
          { ex: ex('a', 'pair'), sets: [{ kg: 8, value: 12 }, {}] },
          { ex: ex('b', 'body'), sets: [{ kg: 5, value: 10 }] },
          { ex: ex('c', 'stack'), sets: [{ kg: 40, value: 10 }] },
          { ex: ex('d', 'body', 'seconds'), sets: [{ value: 30 }] },
        ],
      },
      (e) => (e.load === 'stack' ? 'kg' : undefined),
    )!;
    expect(w.sets).toEqual([
      { exerciseId: 'a', exercise: 'a', loadKg: 8, reps: 12 },
      { exerciseId: 'b', exercise: 'b', loadKg: null, reps: 10 },
      { exerciseId: 'c', exercise: 'c', loadKg: 40, loadUnit: 'kg', reps: 10 },
      { exerciseId: 'd', exercise: 'd', loadKg: null, seconds: 30 },
    ]);
    expect(w.source).toBe('app');
  });
  it('a cardio-only workout can be saved; an empty cardio form is dropped', () => {
    const base = { date: '2026-12-01', sessionId: 'G1', planName: 'P', place: 'gym' as const, rows: [] };
    expect(pastWorkoutOf({ ...base, cardio: [emptyCardio()] })).toBeUndefined();
    expect(pastWorkoutOf({ ...base, cardio: [editCardio(editCardio(emptyCardio(), 'minutes', 20), 'km', 2)] })?.cardio).toEqual([{ kind: 'treadmill', minutes: 20, km: 2, speedKmh: 6 }]);
  });
});

describe('typing into the cardio form', () => {
  it('the third of time, distance and speed follows the last two typed', () => {
    let d = emptyCardio();
    d = editCardio(d, 'minutes', 30);
    d = editCardio(d, 'speedKmh', 6);
    expect(d).toMatchObject({ minutes: 30, speedKmh: 6, km: 3, touched: ['minutes', 'speedKmh'] });
    d = editCardio(d, 'km', 4);
    expect(d).toMatchObject({ km: 4, speedKmh: 6, touched: ['speedKmh', 'km'] });
    expect(d.minutes).toBe(40);
    d = editCardio(d, 'speedKmh', undefined);
    expect(d).toMatchObject({ km: 4, touched: ['km'] });
    expect(d.minutes).toBeUndefined();
  });
});
