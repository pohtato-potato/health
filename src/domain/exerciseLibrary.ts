import type { ExerciseDef } from './plan';

/**
 * Exercises that live outside the plan's sessions: done in the gym or added on the day. They give an exercise id its
 * name, load kind, measure and muscle tags, so sets logged under it count in sets per muscle, cards and records.
 * Seeded with the gym exercises imported on 2 Dec 2026; Hevy and "+ Add an exercise" add to it.
 */
const lib = (id: string, name: string, load: ExerciseDef['load'], family: string, kit: string, extra: Partial<ExerciseDef> = {}): ExerciseDef => ({
  id, order: '1', name, sets: 3, reps: [8, 12], load, family, kit, ...extra,
});

export const SEED_LIBRARY: ExerciseDef[] = [
  lib('pec-deck-fly', 'Pec deck fly', 'stack', 'push-horizontal', 'machine', { machine: 'Pec deck', isolation: true }),
  lib('machine-pulldown', 'Machine pulldown', 'stack', 'pull-vertical', 'machine', { machine: 'Pulldown machine' }),
  lib('reverse-grip-pulldown', 'Reverse-grip pulldown', 'stack', 'pull-vertical', 'cable', { machine: 'Lat pulldown' }),
  lib('gym-wrist-curl', 'Wrist curl', 'pair', 'grip', 'dumbbell', { isolation: true }),
  lib('machine-shoulder-press', 'Machine shoulder press', 'plates', 'shoulders', 'machine', { machine: 'Shoulder press machine' }),
  lib('db-preacher-curl', 'Preacher curl', 'single', 'biceps', 'dumbbell', { isolation: true }),
  lib('triceps-pushdown', 'Triceps pushdown', 'stack', 'triceps', 'cable', { machine: 'Cable stack', isolation: true }),
  lib('leg-raise', 'Leg raise', 'body', 'core', 'bodyweight'),
  lib('dead-hang', 'Dead hang', 'body', 'grip', 'bodyweight', { measure: 'seconds', seconds: [20, 60], reps: undefined }),
  lib('chin-up', 'Chin-up', 'body', 'pull-vertical', 'bodyweight', { reps: [4, 10] }),
];

/** The library with any seed the owner doesn't have yet put in; everything already there is kept as it is. */
export function withSeeds(library: ExerciseDef[] | undefined): ExerciseDef[] {
  const have = new Set((library ?? []).map((e) => e.id));
  return [...(library ?? []), ...SEED_LIBRARY.filter((e) => !have.has(e.id))];
}

/** What a new exercise is for, in plain words, with the family tag the muscle counts read. */
export const FAMILY_CHOICES: { id: string; label: string }[] = [
  { id: 'push-horizontal', label: 'Chest' },
  { id: 'push-vertical', label: 'Overhead press' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'pull-horizontal', label: 'Rows' },
  { id: 'pull-vertical', label: 'Pulldowns and pull-ups' },
  { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' },
  { id: 'grip', label: 'Grip and forearms' },
  { id: 'core', label: 'Core' },
  { id: 'squat', label: 'Squats' },
  { id: 'lunge', label: 'Lunges' },
  { id: 'hinge', label: 'Hinges' },
  { id: 'calves', label: 'Calves' },
];
