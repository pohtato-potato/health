import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { getSettings } from '../src/db/actions';
import { HealthDB, db, setDatabase } from '../src/db/db';
import { SEED_HEVY_NAMES, matchHevyName } from '../src/domain/hevy/match';
import { parseHevyText } from '../src/domain/hevy/parse';
import { OTHER_GYM_SESSION, cardioNote, findDuplicate, loadUnitOf, saveHevyWorkout, startMs, type HevySaveInput } from '../src/domain/hevy/save';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`hevy-${++n}`));
  await db.open();
});

const fx = (name: string) => readFileSync(new URL(`./fixtures/hevy/${name}.txt`, import.meta.url), 'utf8');

const idOf = (name: string) => {
  const m = matchHevyName(name, { names: SEED_HEVY_NAMES });
  return m.kind === 'exercise' || m.kind === 'new' ? m.id : '';
};

/** What the check screen hands over for a parsed workout, with every name matched through the seed. */
function inputFrom(text: string, session = 'G2'): HevySaveInput {
  const w = parseHevyText(text);
  return {
    date: w.date!,
    startTime: w.startTime!,
    minutes: w.minutes!,
    session,
    planName: 'Test plan',
    planVersion: '1.2',
    exercises: w.exercises.map((e) => ({
      exerciseId: idOf(e.name),
      name: e.name,
      load: e.name.includes('Dumbbell') ? 'pair' : e.sets.some((s) => s.loadKg) ? 'stack' : 'body',
      sets: e.sets.map((s) => ({ setNo: s.setNo, loadKg: s.loadKg, reps: s.reps, seconds: s.seconds })),
    })),
    cardio: w.cardio,
    remember: Object.fromEntries(w.exercises.map((e) => [e.name, idOf(e.name)])),
  };
}

describe('saving a Hevy workout', () => {
  it('writes the 2 Dec session and its 13 sets in the hand-import shape', async () => {
    const s = await saveHevyWorkout(inputFrom(fx('workout-2026-12-02')));
    expect(s).toMatchObject({
      date: '2026-12-02',
      session: 'G2',
      planName: 'Test plan',
      planVersion: '1.2',
      status: 'done',
      short: false,
      place: 'gym',
      notes: 'From Hevy',
      flags: [],
      source: 'hevy',
      exercises: ['dead-hang', 'machine-pulldown', 'machine-row', 'reverse-grip-pulldown', 'hammer-curl'],
    });
    expect(s.startedAt).toBe(startMs('2026-12-02', '17:04'));
    expect(s.endedAt! - s.startedAt).toBe(75 * 60_000);
    expect(await db.sessions.get(s.id)).toEqual(s);

    const sets = (await db.sets.where('sessionId').equals(s.id).toArray()).sort((a, b) => a.at - b.at);
    expect(sets).toHaveLength(13);
    expect(sets.every((x) => x.side === 'both' && x.date === '2026-12-02' && x.session === 'G2')).toBe(true);
    // Spread inside the session, in order.
    expect(sets[0].at).toBeGreaterThan(s.startedAt);
    expect(sets[12].at).toBeLessThan(s.endedAt!);
    expect(new Set(sets.map((x) => x.at)).size).toBe(13);
    const hang = sets.filter((x) => x.exerciseId === 'dead-hang');
    expect(hang.map((x) => [x.seconds, x.loadKg, x.reps, x.loadUnit])).toEqual([
      [30, null, undefined, undefined],
      [22, null, undefined, undefined],
      [27, null, undefined, undefined],
    ]);
    const pull = sets.filter((x) => x.exerciseId === 'machine-pulldown');
    expect(pull.map((x) => [x.setNo, x.loadKg, x.reps, x.loadUnit, x.exercise])).toEqual([
      [1, 100, 21, 'kg', 'Lat Pulldown (Machine)'],
      [2, 110, 20, 'kg', 'Lat Pulldown (Machine)'],
      [3, 120, 12, 'kg', 'Lat Pulldown (Machine)'],
    ]);
    const curl = sets.filter((x) => x.exerciseId === 'hammer-curl');
    expect(curl.map((x) => [x.loadKg, x.loadUnit])).toEqual([
      [7.5, undefined],
      [7.5, undefined],
      [7.5, undefined],
    ]);
    expect(sets.reduce((v, x) => v + (x.loadKg && x.reps ? x.loadKg * x.reps : 0), 0)).toBe(7227.5);
  });

  it('puts treadmill rows in the notes until the cardio table exists', async () => {
    const s = await saveHevyWorkout(inputFrom(fx('workout-2026-12-01'), OTHER_GYM_SESSION));
    expect(s.notes).toBe('From Hevy · Treadmill 1 km');
    expect(s.session).toBe('G');
    expect(await db.sets.where('sessionId').equals(s.id).count()).toBe(10);
  });

  it('remembers the mappings the owner picked', async () => {
    const input = inputFrom(fx('workout-2026-12-02'));
    input.remember = { 'Some New Lift': 'some-new-lift' };
    await saveHevyWorkout(input);
    expect((await getSettings()).hevyNames).toEqual({ 'Some New Lift': 'some-new-lift' });
  });

  it('flags a duplicate on the same date and start time, and only then', async () => {
    expect(await findDuplicate('2026-12-02', '17:04')).toBeUndefined();
    const s = await saveHevyWorkout(inputFrom(fx('workout-2026-12-02')));
    expect((await findDuplicate('2026-12-02', '17:04'))?.id).toBe(s.id);
    expect(await findDuplicate('2026-12-02', '17:05')).toBeUndefined();
    expect(await findDuplicate('2026-12-02', '19:45')).toBeUndefined();
    expect(await findDuplicate('2026-12-01', '17:04')).toBeUndefined();
  });

  it('knows which load kinds are kg numbers', () => {
    expect(loadUnitOf('stack')).toBe('kg');
    expect(loadUnitOf('barbell')).toBe('kg');
    expect(loadUnitOf('plates')).toBe('kg');
    expect(loadUnitOf('pair')).toBeUndefined();
    expect(loadUnitOf('body')).toBeUndefined();
    expect(cardioNote({ kind: 'treadmill', name: 'Treadmill', km: 2.5, minutes: 20 })).toBe('Treadmill 2.5 km, 20 min');
    expect(cardioNote({ kind: 'treadmill', name: 'Treadmill' })).toBe('Treadmill');
  });
});
