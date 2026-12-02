import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkTotals, mergeHevyWorkouts, parseDateLine, parseHevyText, parseMinutes, volumeOf, type HevyWorkout } from '../src/domain/hevy/parse';

const fx = (n: string) => readFileSync(new URL(`./fixtures/hevy/${n}.txt`, import.meta.url), 'utf8');

const flat = (w: HevyWorkout) => w.exercises.map((e) => [e.name, e.sets.map((s) => (s.seconds !== undefined ? `${s.seconds}s` : s.loadKg ? `${s.loadKg}x${s.reps}` : `${s.reps}`))] as const);

describe('Hevy parser, clean text', () => {
  it('reads 2 Dec: 13 sets, 7,227.5 kg', () => {
    const w = parseHevyText(fx('workout-2026-12-02'));
    expect(w).toMatchObject({ kind: 'workout', date: '2026-12-02', startTime: '17:04', minutes: 75, totals: { volumeKg: 7227.5, sets: 13 } });
    expect(flat(w)).toEqual([
      ['Dead Hang', ['30s', '22s', '27s']],
      ['Lat Pulldown (Machine)', ['100x21', '110x20', '120x12']],
      ['Seated Row (Machine)', ['25x12', '25x16', '25x12']],
      ['Reverse Grip Lat Pulldown (Cable)', ['25x12']],
      ['Hammer Curl (Dumbbell)', ['7.5x12', '7.5x7', '7.5x6']],
    ]);
    expect(volumeOf(w)).toBe(7227.5);
    expect(checkTotals(w).ok).toBe(true);
    expect(w.warnings).toEqual([]);
  });

  it('reads 1 Dec: 10 lifting sets and a treadmill km, 4,595 kg', () => {
    const w = parseHevyText(fx('workout-2026-12-01'));
    expect(w).toMatchObject({ date: '2026-12-01', startTime: '17:35', minutes: 93, totals: { volumeKg: 4595, sets: 11 } });
    expect(w.exercises.map((e) => e.name)).toEqual(['Lat Pulldown (Cable)', 'Chest Press (Machine)', 'Butterfly (Pec Deck)', 'Triceps Rope Pushdown']);
    expect(w.exercises.reduce((n, e) => n + e.sets.length, 0)).toBe(10);
    expect(w.cardio).toEqual([{ kind: 'treadmill', name: 'Treadmill', km: 1, minutes: 0 }]);
    expect(volumeOf(w)).toBe(4595);
    expect(checkTotals(w).ok).toBe(true);
  });

  it('reads the routine: 20 sets, no date', () => {
    const w = parseHevyText(fx('routine-day-1-log'));
    expect(w).toMatchObject({ kind: 'routine', title: 'Day 1 log', date: null, startTime: null });
    expect(w.exercises).toHaveLength(10);
    expect(w.exercises.reduce((n, e) => n + e.sets.length, 0)).toBe(20);
    expect(flat(w).slice(-3)).toEqual([
      ['Leg Raise Parallel Bars', ['12']],
      ['Dead Hang', ['18s']],
      ['Chin Up', ['1']],
    ]);
    expect(w.exercises[0].sets[0]).toMatchObject({ loadKg: 70, reps: 20 });
  });
});

describe('Hevy parser, raw OCR text', () => {
  it('2 Dec: repairs the lost decimal and reps from the totals', () => {
    const w = parseHevyText(fx('workout-2026-12-02-ocr'));
    expect(w).toMatchObject({ date: '2026-12-02', startTime: '17:04', minutes: 75, totals: { sets: 13 } });
    expect(w.totals.volumeKg).toBeCloseTo(7227.5);
    expect(w.exercises.reduce((n, e) => n + e.sets.length, 0)).toBe(13);
    expect(volumeOf(w)).toBe(7227.5);
    const hammer = w.exercises.find((e) => e.name.startsWith('Hammer'))!;
    expect(hammer.sets.map((s) => [s.loadKg, s.reps])).toEqual([[7.5, 12], [7.5, 7], [7.5, 6]]);
    expect(hammer.sets.filter((s) => s.unsure).length).toBeGreaterThan(0);
    expect(w.exercises.map((e) => e.name)).toEqual(['Dead Hang', 'Lat Pulldown (Machine)', 'Seated Row (Machine)', 'Reverse Grip Lat Pulldown (Cable)', 'Hammer Curl (Dumbbell)']);
    expect(w.warnings).toEqual([]);
  });

  it('1 Dec: all ten sets and the treadmill', () => {
    const w = parseHevyText(fx('workout-2026-12-01-ocr'));
    expect(w).toMatchObject({ date: '2026-12-01', startTime: '17:35', minutes: 93, totals: { volumeKg: 4595, sets: 11 } });
    expect(w.exercises.reduce((n, e) => n + e.sets.length, 0)).toBe(10);
    expect(w.cardio).toHaveLength(1);
    expect(w.cardio[0]).toMatchObject({ kind: 'treadmill', km: 1 });
    expect(volumeOf(w)).toBe(4595);
    expect(w.warnings).toEqual([]);
  });

  it('routine: 20 sets, no date, and marks the digit-drop suspects', () => {
    const w = parseHevyText(fx('routine-day-1-log-ocr'));
    expect(w.kind).toBe('routine');
    expect(w.date).toBeNull();
    expect(w.exercises.reduce((n, e) => n + e.sets.length, 0)).toBe(20);
    const sus = w.exercises.flatMap((e) => e.sets).filter((s) => s.unsure);
    expect(sus.length).toBeGreaterThan(0);
  });
});

describe('Hevy parser pieces', () => {
  it('date lines', () => {
    expect(parseDateLine('Tuesday, Dec 1, 2026, 17:35')).toEqual({ date: '2026-12-01', time: '17:35' });
    expect(parseDateLine('ueaday, Dec 1,2026, 1735')).toEqual({ date: '2026-12-01', time: '17:35' });
    expect(parseDateLine('Monday, Nov 24, 2026, 5:30 PM')).toEqual({ date: '2026-11-24', time: '17:30' });
    expect(parseDateLine('Evening workout')).toBeNull();
  });
  it('lengths', () => {
    expect(parseMinutes('1h 33min')).toBe(93);
    expect(parseMinutes('45min')).toBe(45);
    expect(parseMinutes('Th33min 4,595kg 11')).toBe(93);
    expect(parseMinutes('thiSmin')).toBe(75);
    expect(parseMinutes('2h')).toBe(120);
  });
  it('shapes: distance and time rows', () => {
    const w = parseHevyText('Workout Detail\nWednesday, Dec 2, 2026, 17:04\nTreadmill\nSET DISTANCE & DURATION\n1 2.5 km - 20min\nPlank\nSET TIME\n1 01:05\nCurl\nSET REPS\n1 12\n');
    expect(w.cardio).toEqual([{ kind: 'treadmill', name: 'Treadmill', km: 2.5, minutes: 20 }]);
    expect(flat(w)).toEqual([['Plank', ['65s']], ['Curl', ['12']]]);
  });
  it('joins two screenshots of one workout and does not read a set twice', () => {
    const a = parseHevyText('Workout Detail\nTuesday, Dec 1, 2026, 17:35\n1h 33min 4,595 kg 11\nLat Pulldown (Cable)\nSET WEIGHT & REPS\n1 30 kg x 16\n2 30 kg x 12\n');
    const b = parseHevyText('Lat Pulldown (Cable)\nSET WEIGHT & REPS\n2 30 kg x 12\n3 30 kg x 11\nChest Press (Machine)\nSET WEIGHT & REPS\n1 100 kg x 10\n');
    const m = mergeHevyWorkouts([a, b]);
    expect(m.date).toBe('2026-12-01');
    expect(flat(m)).toEqual([['Lat Pulldown (Cable)', ['30x16', '30x12', '30x11']], ['Chest Press (Machine)', ['100x10']]]);
  });
  it('flags totals that disagree', () => {
    const w = parseHevyText('Workout Detail\nTuesday, Dec 1, 2026, 17:35\n1h 33min 999 kg 3\nLat Pulldown (Cable)\n1 30 kg x 16\n');
    expect(w.warnings.length).toBe(2);
  });
});

describe('Hevy parser, lost spaces', () => {
  it('splits a set number that ran into the weight', () => {
    const w = parseHevyText('Workout Detail\nTuesday, Dec 1, 2026, 17:35\nHammer Curl (Dumbbell)\nSET WEIGHT & REPS\n17.5kgx 12\n2 7.5 kg x 7\nSmith Squat\n140 kgx8\n2100 kg x 5\n');
    expect(flat(w)).toEqual([['Hammer Curl (Dumbbell)', ['7.5x12', '7.5x7']], ['Smith Squat', ['40x8', '100x5']]]);
    expect(w.exercises[0].sets[0].unsure).toMatch(/ran together/);
  });
});
