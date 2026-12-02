/**
 * Maps Hevy's exercise names to Health's exercise ids, and guesses which plan session a Hevy workout was.
 * Pure. The remembered mappings live in `settings.hevyNames` (Hevy name -> exercise id).
 */
import { allExercises, hasGym, type ExerciseDef, type LoadKind, type PlanDef, type SessionDef } from '../plan';
import { editDistance, type HevyWorkout } from './parse';

/** The 15 mappings used on 2 Dec 2026. `cardio` marks rows that become cardio entries, not sets. */
export const CARDIO_ID = 'cardio';
export const SEED_HEVY_NAMES: Record<string, string> = {
  'Chest Press (Machine)': 'chest-press',
  'Lat Pulldown (Cable)': 'lat-pulldown',
  'Triceps Rope Pushdown': 'rope-pushdown',
  'Seated Row (Machine)': 'machine-row',
  'Hammer Curl (Dumbbell)': 'hammer-curl',
  'Butterfly (Pec Deck)': 'pec-deck-fly',
  'Lat Pulldown (Machine)': 'machine-pulldown',
  'Reverse Grip Lat Pulldown (Cable)': 'reverse-grip-pulldown',
  'Seated Palms Up Wrist Curl': 'gym-wrist-curl',
  'Shoulder Press (Machine Plates)': 'machine-shoulder-press',
  'Preacher Curl (Dumbbell)': 'db-preacher-curl',
  'Triceps Pushdown': 'triceps-pushdown',
  'Leg Raise Parallel Bars': 'leg-raise',
  'Dead Hang': 'dead-hang',
  'Chin Up': 'chin-up',
  Treadmill: CARDIO_ID,
};

export const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function similarity(a: string, b: string): number {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return 0;
  return 1 - editDistance(x, y) / Math.max(x.length, y.length);
}

/** Seed plus what the owner has remembered; the remembered ones win. */
export function hevyNamesOf(settings: { hevyNames?: Record<string, string> } | undefined): Record<string, string> {
  return { ...SEED_HEVY_NAMES, ...(settings?.hevyNames ?? {}) };
}

/** kebab-case id for a new exercise made from a Hevy name. */
export function idFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(([^)]*)\)/g, ' $1 ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface KnownExercise {
  id: string;
  name: string;
}

export type NameMatch =
  | { kind: 'cardio' }
  | { kind: 'exercise'; id: string; name?: string; how: 'remembered' | 'plan' | 'library' | 'used' | 'close'; unsure: boolean }
  | { kind: 'new'; id: string };

/**
 * Where a Hevy name goes. Order: remembered (and seeded) mappings; the plan's own exercise names; the exercise library; exercises used
 * before; then a close spelling of any of those, marked unsure; otherwise a new exercise.
 */
export function matchHevyName(name: string, ctx: { names: Record<string, string>; plan?: PlanDef; used?: KnownExercise[]; library?: KnownExercise[] }): NameMatch {
  const key = normName(name);
  const names = Object.entries(ctx.names);
  const exact = names.find(([k]) => normName(k) === key);
  if (exact) return exact[1] === CARDIO_ID ? { kind: 'cardio' } : { kind: 'exercise', id: exact[1], how: 'remembered', unsure: false };

  const planEx: KnownExercise[] = ctx.plan ? allExercises(ctx.plan).map((e) => ({ id: e.id, name: e.name })) : [];
  const inPlan = planEx.find((e) => normName(e.name) === key);
  if (inPlan) return { kind: 'exercise', id: inPlan.id, name: inPlan.name, how: 'plan', unsure: false };
  // The exercise library (settings.exerciseLibrary): an exact name or id.
  const lib = (ctx.library ?? []).find((e) => normName(e.name) === key || normName(e.id) === key);
  if (lib) return { kind: 'exercise', id: lib.id, name: lib.name, how: 'library', unsure: false };
  const used = (ctx.used ?? []).find((e) => normName(e.name) === key);
  if (used) return { kind: 'exercise', id: used.id, name: used.name, how: 'used', unsure: false };

  // A close spelling (OCR slips). At least 0.8 alike, and clearly better than the runner-up.
  const pool: { score: number; id: string | typeof CARDIO_ID; name?: string }[] = [
    ...names.map(([k, id]) => ({ score: similarity(k, name), id, name: k })),
    ...planEx.map((e) => ({ score: similarity(e.name, name), id: e.id, name: e.name })),
    ...(ctx.library ?? []).map((e) => ({ score: similarity(e.name, name), id: e.id, name: e.name })),
    ...(ctx.used ?? []).map((e) => ({ score: similarity(e.name, name), id: e.id, name: e.name })),
  ].sort((a, b) => b.score - a.score);
  const best = pool[0];
  if (best && best.score >= 0.8) {
    if (best.id === CARDIO_ID) return { kind: 'cardio' };
    return { kind: 'exercise', id: best.id, name: best.name, how: 'close', unsure: true };
  }
  return { kind: 'new', id: idFromName(name) };
}

/** The sessions a gym workout may be: the plan's gym rotation, or every session when the plan has no gym. */
export function gymSessions(plan: PlanDef): SessionDef[] {
  if (!hasGym(plan)) return plan.sessions;
  const ids = new Set(plan.rotations!.gym);
  return plan.sessions.filter((s) => ids.has(s.id));
}

export interface SessionGuess {
  session: SessionDef | null;
  /** Share of the workout's mapped exercises that this session has, 0..1. */
  overlap: number;
  /** Per session, for showing the alternatives. */
  all: { id: string; name: string; overlap: number; shared: number }[];
}

/**
 * The plan session whose exercises overlap the workout's the most. Needs at least half of the workout's
 * exercises, and two of them (one when the workout only has one), otherwise it is "Other gym workout" (null).
 */
export function guessSession(plan: PlanDef, exerciseIds: string[]): SessionGuess {
  const ids = [...new Set(exerciseIds)];
  const all = gymSessions(plan).map((s) => {
    const have = new Set(s.exercises.map((e: ExerciseDef) => e.id));
    const shared = ids.filter((id) => have.has(id)).length;
    return { id: s.id, name: s.name, shared, overlap: ids.length ? shared / ids.length : 0, extra: s.exercises.length - shared };
  });
  all.sort((a, b) => b.overlap - a.overlap || b.shared - a.shared || a.extra - b.extra);
  const best = all[0];
  const need = ids.length === 1 ? 1 : 2;
  const ok = best && best.overlap >= 0.5 && best.shared >= need;
  return {
    session: ok ? gymSessions(plan).find((s) => s.id === best.id) ?? null : null,
    overlap: best?.overlap ?? 0,
    all: all.map(({ id, name, overlap, shared }) => ({ id, name, overlap, shared })),
  };
}

/** Mappings to remember from the owner's picks on the check screen: Hevy name -> exercise id, cardio excluded. */
export function rememberable(w: Pick<HevyWorkout, 'exercises'>, picks: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of w.exercises) if (picks[e.name] && picks[e.name] !== CARDIO_ID) out[e.name] = picks[e.name];
  return out;
}

/** A starting guess at what a Hevy exercise's number means, from its name; the check screen lets it be changed. */
export function guessLoadKind(name: string, hasLoad: boolean): LoadKind {
  const n = name.toLowerCase();
  if (!hasLoad) return 'body';
  if (n.includes('machine plates') || n.includes('plate loaded')) return 'plates';
  if (n.includes('barbell')) return 'barbell';
  if (n.includes('dumbbell') || n.includes('dumbell')) return 'pair';
  if (n.includes('machine') || n.includes('cable') || n.includes('pec deck') || n.includes('pulldown') || n.includes('pushdown')) return 'stack';
  return 'pair';
}
