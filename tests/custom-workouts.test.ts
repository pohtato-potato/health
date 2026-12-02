import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_PLAN } from '../src/domain/defaultPlan';
import { addWorkout, exerciseIdFor, makeExercise, removeWorkout } from '../src/domain/planEdit';
import { findExercise, rotationOf, setExerciseLibrary, validatePlan, placeOfSession, type PlanDef } from '../src/domain/plan';
import { SEED_LIBRARY, withSeeds } from '../src/domain/exerciseLibrary';
import { musclesOf, weeklyHardSets } from '../src/domain/muscles';
import type { SetEntry } from '../src/domain/types';

afterEach(() => setExerciseLibrary(undefined));

const withGym: PlanDef = { ...DEFAULT_PLAN, sessions: [...DEFAULT_PLAN.sessions, { id: 'G1', name: 'Gym', focus: '', minutes: 40, exercises: [{ id: 'x1', order: '1', name: 'X', sets: 3, reps: [8, 12], load: 'stack' }], short: [] }], rotations: { home: DEFAULT_PLAN.rotation, gym: ['G1'] } };

describe('new workouts', () => {
  it('joins the chosen place and validates, though it has no exercises yet', () => {
    const { plan, id } = addWorkout(withGym, { name: 'Pull day', place: 'gym', focus: 'Back' });
    expect(id).toBe('C1');
    expect(rotationOf(plan, 'gym')).toEqual(['G1', 'C1']);
    expect(rotationOf(plan, 'home')).toEqual(DEFAULT_PLAN.rotation);
    expect(placeOfSession(plan, 'C1')).toBe('gym');
    expect(validatePlan(plan)).toEqual([]);
  });
  it('a plan with one rotation gets a gym rotation only when the workout is gym', () => {
    const home = addWorkout(DEFAULT_PLAN, { name: 'Extra', place: 'home' });
    expect(home.plan.rotations).toBeUndefined();
    expect(home.plan.rotation).toContain('C1');
    const gym = addWorkout(DEFAULT_PLAN, { name: 'Gym', place: 'gym' });
    expect(gym.plan.rotations).toEqual({ home: DEFAULT_PLAN.rotation, gym: ['C1'] });
    expect(validatePlan(gym.plan)).toEqual([]);
  });
  it('an imported plan still needs exercises in a session that is not custom', () => {
    const bad = { ...withGym, sessions: [...withGym.sessions, { id: 'Z', name: 'Z', focus: '', minutes: 1, exercises: [], short: [] }] };
    expect(validatePlan(bad).join()).toMatch(/no exercises/);
  });
  it('ids skip ones a past session carries', () => {
    expect(addWorkout(withGym, { name: 'A', place: 'gym' }, ['C1']).id).toBe('C2');
  });
  it('removing takes it out of every list and refuses to remove the last workout', () => {
    const { plan, id } = addWorkout(withGym, { name: 'Pull', place: 'gym' });
    const back = removeWorkout(plan, id);
    expect(back.sessions.some((s) => s.id === id)).toBe(false);
    expect(rotationOf(back, 'gym')).toEqual(['G1']);
    expect(validatePlan(back)).toEqual([]);
    const one: PlanDef = { ...DEFAULT_PLAN, sessions: [DEFAULT_PLAN.sessions[0]], rotation: [DEFAULT_PLAN.sessions[0].id], rotations: undefined, flags: [] };
    expect(removeWorkout(one, one.sessions[0].id)).toBe(one);
  });
});

describe('new exercises', () => {
  it('builds one with a unique id and the right range field', () => {
    const e = makeExercise({ name: 'Cable Crunch', load: 'stack', measure: 'reps', sets: 3, range: [12, 8] });
    expect(e).toMatchObject({ id: 'cable-crunch', reps: [8, 12], measure: 'reps', sets: 3 });
    expect(makeExercise({ name: 'Plank', load: 'body', measure: 'seconds', sets: 2, range: [30, 60] }).seconds).toEqual([30, 60]);
    expect(makeExercise({ name: 'Carry', load: 'pair', measure: 'steps', sets: 2, range: [20, 40] }).steps).toEqual([20, 40]);
    expect(exerciseIdFor('Cable Crunch', ['cable-crunch', 'cable-crunch-2'])).toBe('cable-crunch-3');
    expect(exerciseIdFor('!!!', [])).toBe('exercise');
  });
});

describe('the exercise library', () => {
  it('has the ten 2 Dec gym exercises with their tags', () => {
    expect(SEED_LIBRARY.map((e) => e.id).sort()).toEqual(['chin-up', 'db-preacher-curl', 'dead-hang', 'gym-wrist-curl', 'leg-raise', 'machine-pulldown', 'machine-shoulder-press', 'pec-deck-fly', 'reverse-grip-pulldown', 'triceps-pushdown']);
    expect(SEED_LIBRARY.find((e) => e.id === 'dead-hang')).toMatchObject({ measure: 'seconds', family: 'grip' });
    expect(SEED_LIBRARY.find((e) => e.id === 'pec-deck-fly')).toMatchObject({ kit: 'machine', family: 'push-horizontal' });
  });
  it('findExercise looks in the plan, then the library', () => {
    expect(findExercise(DEFAULT_PLAN, 'pec-deck-fly')).toBeUndefined();
    setExerciseLibrary(SEED_LIBRARY);
    expect(findExercise(DEFAULT_PLAN, 'pec-deck-fly')?.name).toBe('Pec deck fly');
    expect(findExercise(withGym, 'x1')?.name).toBe('X');
    expect(findExercise(DEFAULT_PLAN, 'chin-up', [{ ...SEED_LIBRARY[0], id: 'chin-up', name: 'Mine' }])?.name).toBe('Mine');
  });
  it('seeding keeps what is there and adds what is missing', () => {
    const mine = { ...SEED_LIBRARY[0], name: 'My fly' };
    const out = withSeeds([mine]);
    expect(out).toHaveLength(SEED_LIBRARY.length);
    expect(out.find((e) => e.id === mine.id)?.name).toBe('My fly');
  });
  it('library exercises count in sets per muscle by their family', () => {
    setExerciseLibrary(SEED_LIBRARY);
    expect(musclesOf({ id: 'dead-hang', name: 'Dead hang' }).primary).toEqual(['forearms']);
    expect(musclesOf({ id: 'machine-pulldown', name: 'Machine pulldown' }).primary).toContain('lats');
    const set = (exerciseId: string): SetEntry => ({ id: exerciseId, sessionId: 's', date: '2026-12-02', session: 'G', exerciseId, exercise: exerciseId, setNo: 1, side: 'both', loadKg: 40, reps: 10, at: 1 });
    const out = weeklyHardSets([set('pec-deck-fly'), set('triceps-pushdown'), set('db-preacher-curl'), set('gym-wrist-curl')], DEFAULT_PLAN, '2026-11-30');
    expect(out.chest).toBe(1);
    expect(out.triceps).toBeGreaterThanOrEqual(1);
    expect(out.biceps).toBeGreaterThanOrEqual(1);
    expect(out.forearms).toBeGreaterThanOrEqual(1);
  });
});
