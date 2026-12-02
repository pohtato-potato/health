import { groupExercises, LOAD_KINDS, rotationOf, type ExerciseDef, type LoadKind, type Measure, type Place, type PlanDef, type SessionDef } from './plan';

/**
 * Plan editor operations. Each takes a session and returns a new one with orders renumbered:
 * groups count 1, 2, 3…, and a superset's members are 2a, 2b.
 */

type Groups = ExerciseDef[][];

function renumber(session: SessionDef, groups: Groups): SessionDef {
  const exercises = groups
    .filter((g) => g.length)
    .flatMap((g, i) => g.map((e, j) => ({ ...e, order: g.length > 1 ? `${i + 1}${String.fromCharCode(97 + j)}` : `${i + 1}` })));
  return { ...session, exercises };
}

const groupsOf = (s: SessionDef): Groups => groupExercises(s.exercises).map((g) => [...g]);

export function addExercise(session: SessionDef, ex: ExerciseDef): SessionDef {
  return renumber(session, [...groupsOf(session), [ex]]);
}

/** Removes an exercise; a superset left with one member becomes a single exercise. */
export function removeExercise(session: SessionDef, id: string): SessionDef {
  const groups = groupsOf(session).map((g) => g.filter((e) => e.id !== id));
  return { ...renumber(session, groups), short: session.short.filter((x) => x !== id) };
}

/** Moves the exercise's whole group (a superset moves together) up or down one place. */
export function moveExercise(session: SessionDef, id: string, by: -1 | 1): SessionDef {
  const groups = groupsOf(session);
  const i = groups.findIndex((g) => g.some((e) => e.id === id));
  const j = i + by;
  if (i < 0 || j < 0 || j >= groups.length) return session;
  [groups[i], groups[j]] = [groups[j], groups[i]];
  return renumber(session, groups);
}

/** Pairs an exercise with the one after it as a superset, or splits its superset into singles. */
export function setSuperset(session: SessionDef, id: string, on: boolean): SessionDef {
  const flat = session.exercises;
  const i = flat.findIndex((e) => e.id === id);
  if (i < 0) return session;
  if (!on) {
    const groups = groupsOf(session).flatMap((g) => (g.some((e) => e.id === id) ? g.map((e) => [e]) : [g]));
    return renumber(session, groups);
  }
  const next = flat[i + 1];
  if (!next) return session;
  const groups = groupsOf(session)
    .map((g) => g.filter((e) => e.id !== id && e.id !== next.id))
    .filter((g) => g.length);
  const before = groupsOf(session).findIndex((g) => g.some((e) => e.id === id));
  const kept = groupsOf(session).slice(0, before).map((g) => g.filter((e) => e.id !== next.id)).filter((g) => g.length).length;
  groups.splice(kept, 0, [flat[i], next]);
  return renumber(session, groups);
}

export function updateExercise(session: SessionDef, id: string, patch: Partial<Omit<ExerciseDef, 'id' | 'order'>>): SessionDef {
  return { ...session, exercises: session.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) };
}

// ---- Custom workouts and exercises ------------------------------------------------------------------------------


/** The next free workout id: "C1", "C2"… never one a past session may already carry. */
export function nextWorkoutId(plan: PlanDef, usedBefore: string[] = []): string {
  const taken = new Set([...plan.sessions.map((s) => s.id), ...usedBefore]);
  for (let n = 1; ; n++) if (!taken.has(`C${n}`)) return `C${n}`;
}

/** A new, empty workout that joins one place's rotation. A plan with a single rotation gets home and gym rotations. */
export function addWorkout(plan: PlanDef, input: { name: string; place: Place; focus?: string; minutes?: number }, usedBefore: string[] = []): { plan: PlanDef; id: string } {
  const id = nextWorkoutId(plan, usedBefore);
  const session: SessionDef = { id, name: input.name.trim() || `Workout ${id}`, focus: input.focus?.trim() ?? '', minutes: input.minutes ?? 45, exercises: [], short: [], custom: true };
  if (!plan.rotations && input.place === 'home') return { plan: { ...plan, sessions: [...plan.sessions, session], rotation: [...plan.rotation, id] }, id };
  const home = rotationOf(plan, 'home');
  const gym = plan.rotations?.gym ?? [];
  const rotations = { home: input.place === 'home' ? [...home, id] : home, gym: input.place === 'gym' ? [...gym, id] : gym };
  return { plan: { ...plan, sessions: [...plan.sessions, session], rotation: rotations.home, rotations }, id };
}

/** Takes a workout out of the plan and every rotation. Its history stays: sessions and sets keep their id. Never removes the last one. */
export function removeWorkout(plan: PlanDef, id: string): PlanDef {
  if (plan.sessions.length <= 1 || !plan.sessions.some((s) => s.id === id)) return plan;
  const out = (list: string[]) => list.filter((x) => x !== id);
  return {
    ...plan,
    sessions: plan.sessions.filter((s) => s.id !== id),
    rotation: out(plan.rotation),
    ...(plan.rotations ? { rotations: { home: out(plan.rotations.home), gym: out(plan.rotations.gym) } } : {}),
    ...(plan.extra ? { extra: out(plan.extra) } : {}),
    flags: plan.flags.filter((f) => !f.swap || f.swap.session !== id),
  };
}

export interface NewExercise {
  name: string;
  load: LoadKind;
  measure: Measure;
  sets: number;
  /** The range: reps, seconds or steps, matching the measure. */
  range: [number, number];
  family?: string;
  kit?: string;
}

/** A unique id from a name: "pec-deck-fly", "pec-deck-fly-2". `taken` are ids already in use. */
export function exerciseIdFor(name: string, taken: Iterable<string>): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'exercise';
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** An exercise made in the app: a name, how it is loaded, what a set counts, the sets and the range. */
export function makeExercise(input: NewExercise, taken: Iterable<string> = []): ExerciseDef {
  const lo = Math.max(1, Math.round(Math.min(...input.range)));
  const hi = Math.max(lo, Math.round(Math.max(...input.range)));
  const load = LOAD_KINDS.includes(input.load) ? input.load : 'body';
  return {
    id: exerciseIdFor(input.name, taken),
    order: '1',
    name: input.name.trim(),
    sets: Math.max(1, Math.round(input.sets)),
    load,
    measure: input.measure,
    ...(input.measure === 'seconds' ? { seconds: [lo, hi] as [number, number] } : input.measure === 'steps' ? { steps: [lo, hi] as [number, number] } : { reps: [lo, hi] as [number, number] }),
    ...(input.family ? { family: input.family } : {}),
    ...(input.kit ? { kit: input.kit } : {}),
  };
}
