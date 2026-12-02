import { describe, expect, it } from 'vitest';
import { CARDIO_ID, SEED_HEVY_NAMES, guessLoadKind, guessSession, hevyNamesOf, idFromName, matchHevyName, rememberable } from '../src/domain/hevy/match';
import type { ExerciseDef, PlanDef } from '../src/domain/plan';
import { PLAN } from './fixtures';

const ex = (id: string, name: string): ExerciseDef => ({ id, order: '1', name, sets: 3, reps: [8, 12], load: 'stack' });
const gymPlan: PlanDef = {
  ...PLAN,
  rotations: { home: ['A', 'B'], gym: ['G1', 'G2'] },
  sessions: [
    ...PLAN.sessions,
    { id: 'G1', name: 'Gym 1', focus: 'Push', minutes: 60, short: [], exercises: [ex('chest-press', 'Chest press'), ex('lat-pulldown', 'Lat pulldown'), ex('pec-deck-fly', 'Pec deck fly'), ex('rope-pushdown', 'Rope pushdown')] },
    { id: 'G2', name: 'Gym 2', focus: 'Pull', minutes: 60, short: [], exercises: [ex('machine-pulldown', 'Machine pulldown'), ex('machine-row', 'Machine row'), ex('hammer-curl', 'Hammer curl'), ex('dead-hang', 'Dead hang')] },
  ],
};

describe('Hevy names', () => {
  it('looks in the exercise library by exact name or id before guessing', () => {
    const library = [{ id: 'made-up-lift', name: 'Made Up Lift' }];
    const names = hevyNamesOf(undefined);
    expect(matchHevyName('made up lift', { names, library })).toMatchObject({ kind: 'exercise', id: 'made-up-lift', how: 'library', unsure: false });
    expect(matchHevyName('Made-Up-Lift', { names, library })).toMatchObject({ id: 'made-up-lift', how: 'library' });
    expect(matchHevyName('Made Up Liftt', { names, library })).toMatchObject({ id: 'made-up-lift', how: 'close', unsure: true });
    expect(matchHevyName('Made Up Lift', { names })).toMatchObject({ kind: 'new' });
  });
  it('seeds the 15 mappings and treadmill', () => {
    expect(Object.keys(SEED_HEVY_NAMES)).toHaveLength(16);
    expect(SEED_HEVY_NAMES['Treadmill']).toBe(CARDIO_ID);
    expect(Object.values(SEED_HEVY_NAMES).filter((v) => v !== CARDIO_ID)).toHaveLength(15);
  });
  it('remembered mappings win over the seed', () => {
    expect(hevyNamesOf({ hevyNames: { 'Dead Hang': 'my-hang' } })['Dead Hang']).toBe('my-hang');
    expect(hevyNamesOf(undefined)['Chin Up']).toBe('chin-up');
  });
  it('matches exactly, ignoring case and punctuation', () => {
    const names = hevyNamesOf(undefined);
    expect(matchHevyName('chest press machine', { names })).toMatchObject({ kind: 'exercise', id: 'chest-press', unsure: false });
    expect(matchHevyName('Chest Press (Machine)', { names })).toMatchObject({ kind: 'exercise', id: 'chest-press', unsure: false });
    expect(matchHevyName('Treadmill', { names })).toEqual({ kind: 'cardio' });
  });
  it('is forgiving about OCR slips, and says it is unsure', () => {
    const names = hevyNamesOf(undefined);
    expect(matchHevyName('Seated Paims Up Wrist Curl', { names })).toMatchObject({ id: 'gym-wrist-curl', unsure: true });
    expect(matchHevyName('Leo Raise Parallel Bars', { names })).toMatchObject({ id: 'leg-raise', unsure: true });
    expect(matchHevyName('Lat Pulldown (Cable', { names })).toMatchObject({ id: 'lat-pulldown' });
  });
  it('falls back to plan names, exercises used before, then a new exercise', () => {
    const names = {};
    expect(matchHevyName('Hinge', { names, plan: PLAN })).toMatchObject({ id: 'hinge', how: 'plan', unsure: false });
    expect(matchHevyName('Cable Crunch', { names, used: [{ id: 'cable-crunch', name: 'Cable Crunch' }] })).toMatchObject({ id: 'cable-crunch', how: 'used' });
    expect(matchHevyName('Smith Machine Squat', { names, plan: PLAN })).toEqual({ kind: 'new', id: 'smith-machine-squat' });
  });
  it('makes kebab-case ids', () => {
    expect(idFromName('Incline Press (Dumbbell)')).toBe('incline-press-dumbbell');
    expect(idFromName("  Farmer's  Walk! ")).toBe('farmer-s-walk');
  });
  it('remembers the owner picks, not cardio', () => {
    expect(rememberable({ exercises: [{ name: 'A', sets: [] }, { name: 'B', sets: [] }] }, { A: 'x', B: CARDIO_ID })).toEqual({ A: 'x' });
  });
  it('guesses a load kind from the name', () => {
    expect(guessLoadKind('Chest Press (Machine)', true)).toBe('stack');
    expect(guessLoadKind('Shoulder Press (Machine Plates)', true)).toBe('plates');
    expect(guessLoadKind('Hammer Curl (Dumbbell)', true)).toBe('pair');
    expect(guessLoadKind('Dead Hang', false)).toBe('body');
  });
});

describe('guessing the plan session', () => {
  it('picks the gym session with the best overlap', () => {
    expect(guessSession(gymPlan, ['chest-press', 'lat-pulldown', 'pec-deck-fly', 'rope-pushdown']).session?.id).toBe('G1');
    const g = guessSession(gymPlan, ['dead-hang', 'machine-pulldown', 'machine-row', 'reverse-grip-pulldown', 'hammer-curl']);
    expect(g.session?.id).toBe('G2');
    expect(g.overlap).toBeCloseTo(0.8);
  });
  it('never offers a home session for a gym workout', () => {
    expect(guessSession(gymPlan, ['row', 'hinge']).session).toBeNull();
  });
  it('is "other gym workout" when under half overlaps or only one exercise does', () => {
    expect(guessSession(gymPlan, ['chest-press', 'x1', 'x2', 'x3']).session).toBeNull();
    expect(guessSession(gymPlan, ['chest-press', 'x1']).session).toBeNull();
    expect(guessSession(gymPlan, ['chest-press']).session?.id).toBe('G1');
    expect(guessSession(gymPlan, []).session).toBeNull();
  });
  it('uses every session when the plan has no gym rotation', () => {
    expect(guessSession(PLAN, ['row', 'hinge', 'raise']).session?.id).toBe('A');
  });
});
