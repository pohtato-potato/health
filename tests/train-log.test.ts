import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { HealthDB, db, setDatabase } from '../src/db/db';
import { remarkWorkout, removeWorkout, restoreWorkout, saveImportedWorkout, type ImportedWorkout } from '../src/db/pastWorkout';
import { logSet } from '../src/db/actions';
import { weeklyHardSets } from '../src/domain/muscles';
import { pastWorkoutOf } from '../src/domain/pastWorkout';
import { findSession } from '../src/domain/plan';
import { draftWorkout, lifts, newDraft, QUICK, setsByWeek, slotsFor, workoutsOnly } from '../src/domain/trainLog';
import { axisInputFor, loadHealth } from '../src/football/store/gather';
import { sessionStats } from '../src/screens/SessionDone';
import { PLAN } from './fixtures';

let n = 0;
const fresh = async () => {
  setDatabase(new HealthDB(`train-log-${++n}`));
  await db.open();
};
beforeEach(fresh);

const exs = findSession(PLAN, 'A')!.exercises;
const [row] = exs;
const DAY = '2026-12-22';
const meta = { planName: PLAN.name, place: 'home' as const, today: '2026-12-24', now: Date.parse('2026-12-24T12:00:00') };
const settings = { planState: { variants: {}, band: {} } };

/** Row, both sides of set 1, one side of set 2 skipped, the rest left alone. */
function filled(date = DAY) {
  const d = newDraft(date, 'A', []);
  const [l1, r1, l2] = slotsFor(row, 0);
  d.values[l1.key] = { kg: '10', val: '12', state: 'done' };
  d.values[r1.key] = { kg: '10', val: '11', state: 'done' };
  d.values[l2.key] = { kg: '10', val: '12', state: 'skip' };
  return d;
}

/** The same two sets typed into the older past-workout form. */
const oldForm = (date: string, side: 'L' | 'R', reps: number): ImportedWorkout => {
  const w = pastWorkoutOf({ date, sessionId: 'A', planName: PLAN.name, place: 'home', cardio: [], rows: [{ ex: row, sets: [{ kg: 10, value: reps }] }] })!;
  return { ...w, sets: w.sets.map((s) => ({ ...s, side })) };
};

/** Everything football and the totals read, without ids and clock times. */
async function numbers() {
  const h = await loadHealth();
  const sets = await db.sets.toArray();
  const power = axisInputFor(h, '2026-12-24', { rule: 2 });
  return {
    sessions: h.sessions.map((s) => [s.date, s.session, s.status]).sort(),
    sets: h.sets.map((s) => [s.exerciseId, s.side, s.setNo, s.loadKg, s.reps, s.mark ?? '']).sort(),
    week: setsByWeek(sets, '2026-12-24')[3].n,
    muscles: weeklyHardSets(sets, PLAN, '2026-12-21'),
    stats: sessionStats(sets, PLAN),
    football: { records: power.recordsSinceLastMatch, weekSets: power.weekSetsSoFar, done: power.sessionsToday.length + power.weekDoneBefore },
  };
}

describe('logging after a workout', () => {
  it('saves only the sets that were saved: none invented from the plan, none for a skip', () => {
    const w = draftWorkout(filled(), exs, meta, settings)!;
    expect(w.sets.map((s) => [s.exerciseId, s.side, s.setNo, s.loadKg, s.reps])).toEqual([['row', 'L', 1, 10, 12], ['row', 'R', 1, 10, 11]]);
    expect(draftWorkout(newDraft(DAY, 'A', []), exs, meta, settings)).toBeUndefined();
  });

  it('gives the same sets, volume, records and football numbers as the older way of saving', async () => {
    await saveImportedWorkout(oldForm('2026-12-15', 'L', 10));
    const w = oldForm(DAY, 'L', 12);
    await saveImportedWorkout({ ...w, sets: [...w.sets, ...oldForm(DAY, 'R', 11).sets.map((s) => ({ ...s, setNo: 1 }))] });
    const before = await numbers();

    await fresh();
    await saveImportedWorkout(oldForm('2026-12-15', 'L', 10));
    await saveImportedWorkout(draftWorkout(filled(), exs, meta, settings)!);
    expect(await numbers()).toEqual(before);
    expect(before.football.records).toBe(1);
  });

  it('keeps a note with the workout, where the export reads it', async () => {
    const saved = await saveImportedWorkout(draftWorkout({ ...filled(), notes: 'Felt good' }, exs, meta, settings)!);
    expect((await db.sessions.get(saved.session.id))!.notes).toBe('Felt good');
  });

  it('keeps a knee or wrist tag on the set it was said about', async () => {
    const d = filled();
    const [l1] = slotsFor(row, 0);
    d.values[l1.key].discomfort = 'knee';
    await saveImportedWorkout(draftWorkout(d, exs, meta, settings)!);
    expect((await db.sets.toArray()).map((s) => s.discomfort ?? '').sort()).toEqual(['', 'knee']);
  });

  it('keeps left and right as separate lifts', async () => {
    await saveImportedWorkout(draftWorkout(filled(), exs, meta, settings)!);
    expect(lifts(await db.sets.toArray(), await db.sessions.toArray()).map((l) => l.last.side).sort()).toEqual(['L', 'R']);
  });

  it('a quick log counts its sets but is not a plan workout or a lift comparison', async () => {
    const d = { ...filled(), sessionId: QUICK };
    await saveImportedWorkout(draftWorkout(d, exs, meta, settings)!);
    const [sessions, sets] = [await db.sessions.toArray(), await db.sets.toArray()];
    expect(setsByWeek(sets, meta.today)[3].n).toBe(2);
    expect(workoutsOnly(sessions)).toHaveLength(0);
    expect(lifts(sets, sessions)).toHaveLength(0);
  });

  it('a correction re-marks records, and a deleted workout comes back exactly', async () => {
    await saveImportedWorkout(oldForm('2026-12-15', 'L', 12));
    const saved = await saveImportedWorkout(draftWorkout(filled(), exs, meta, settings)!);
    const left = (await db.sets.where('sessionId').equals(saved.session.id).toArray()).find((s) => s.side === 'L')!;
    expect(left.mark).not.toBe('!!');
    await logSet({ ...left, reps: 14 });
    await remarkWorkout(saved.session.id);
    expect((await db.sets.get(left.id))!.mark).toBe('!!');

    const all = async () => [await db.sessions.toArray(), (await db.sets.toArray()).sort((a, b) => a.id.localeCompare(b.id))];
    const before = await all();
    const gone = await removeWorkout(saved.session.id);
    expect(await db.sessions.count()).toBe(1);
    await restoreWorkout(gone!);
    expect(await all()).toEqual(before);
  });
});
