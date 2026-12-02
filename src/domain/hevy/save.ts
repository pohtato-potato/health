/**
 * Writes a checked Hevy workout through the shared `saveImportedWorkout` helper: one TrainingSession (source 'hevy',
 * place 'gym'), one SetEntry per set, cardio rows as real `cardio` entries linked to the session (their steps reach the
 * day), and the late-credit hook for a date before today (the helper runs it). New exercises join `settings.exerciseLibrary`.
 */
import { db } from '../../db/db';
import { patchSettings } from '../../db/actions';
import { saveImportedWorkout, type ImportedSet } from '../../db/pastWorkout';
import type { CardioKind } from '../cardio';
import type { DayKey } from '../dates';
import type { LoadUnit, TrainingSession } from '../types';
import { setExerciseLibrary, type ExerciseDef, type LoadKind, type Measure } from '../plan';
import { makeExercise } from '../planEdit';
import type { HevyCardio } from './parse';

export interface HevySetInput {
  setNo: number;
  loadKg: number | null;
  reps?: number;
  seconds?: number;
}

export interface HevyExerciseInput {
  exerciseId: string;
  /** The name at the time (the plan's, or the new exercise's). */
  name: string;
  load: LoadKind;
  /** A new exercise picked on the check screen: it is added to the library with these. */
  isNew?: boolean;
  measure?: Measure;
  family?: string;
  sets: HevySetInput[];
}

export interface HevySaveInput {
  date: DayKey;
  /** HH:MM, local. */
  startTime: string;
  minutes: number;
  /** The plan session it was, or 'G' for another gym workout. */
  session: string;
  planName: string;
  planVersion?: string;
  exercises: HevyExerciseInput[];
  cardio: HevyCardio[];
  /** Hevy name -> exercise id, to remember. */
  remember?: Record<string, string>;
}

/** Another gym workout, outside the plan's sessions. */
export const OTHER_GYM_SESSION = 'G';

/** Local epoch ms of a date and "HH:MM". */
export function startMs(date: DayKey, time: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0).getTime();
}

/** Machine, cable and barbell numbers are kg and say so; dumbbells are kg per dumbbell and bodyweight has none. */
export function loadUnitOf(load: LoadKind): LoadUnit | undefined {
  return load === 'stack' || load === 'barbell' || load === 'plates' ? 'kg' : undefined;
}

/** Hevy's cardio kinds as the app's. A run is a treadmill; anything unknown is a walk (its distance counts as steps). */
const CARDIO_KIND: Record<HevyCardio['kind'], CardioKind> = { treadmill: 'treadmill', run: 'treadmill', walk: 'walk', cycle: 'cycle', 'cross-trainer': 'cross-trainer', other: 'walk' };

/** A workout already saved for this date and start minute (a repeat of the same screenshot). */
export async function findDuplicate(date: DayKey, startTime: string): Promise<TrainingSession | undefined> {
  const at = startMs(date, startTime);
  const same = await db.sessions.where('date').equals(date).toArray();
  return same.find((s) => Math.abs(s.startedAt - at) < 60_000);
}

/** Adds the exercises that are new to `settings.exerciseLibrary`, keeping the id the sets use. */
async function addToLibrary(exercises: HevyExerciseInput[]): Promise<void> {
  const fresh = exercises.filter((e) => e.isNew);
  if (!fresh.length) return;
  await patchSettings((s) => {
    const lib = s.exerciseLibrary ?? [];
    const have = new Set(lib.map((e) => e.id));
    const add: ExerciseDef[] = [];
    for (const e of fresh) {
      if (have.has(e.exerciseId)) continue;
      have.add(e.exerciseId);
      const measure = e.measure ?? 'reps';
      add.push({ ...makeExercise({ name: e.name, load: e.load, measure, sets: 3, range: measure === 'seconds' ? [20, 60] : [8, 12], family: e.family }), id: e.exerciseId });
    }
    return { exerciseLibrary: [...lib, ...add] };
  });
  setExerciseLibrary((await db.settings.get('app'))?.exerciseLibrary);
}

export async function saveHevyWorkout(input: HevySaveInput): Promise<TrainingSession> {
  const lifted = input.exercises.filter((e) => e.sets.length > 0);
  await addToLibrary(lifted);
  const sets: ImportedSet[] = [];
  for (const ex of lifted) {
    const unit = loadUnitOf(ex.load);
    for (const s of [...ex.sets].sort((a, b) => a.setNo - b.setNo)) {
      sets.push({
        exerciseId: ex.exerciseId,
        exercise: ex.name,
        loadKg: s.loadKg,
        side: 'both',
        ...(s.seconds !== undefined ? { seconds: s.seconds } : { reps: s.reps ?? 0 }),
        ...(unit && s.loadKg !== null ? { loadUnit: unit } : {}),
      });
    }
  }
  const saved = await saveImportedWorkout({
    date: input.date,
    session: input.session,
    planName: input.planName,
    ...(input.planVersion ? { planVersion: input.planVersion } : {}),
    place: 'gym',
    startedAt: startMs(input.date, input.startTime),
    durationMin: Math.max(1, input.minutes),
    notes: 'From Hevy',
    source: 'hevy',
    sets,
    cardio: input.cardio.map((c) => ({
      kind: CARDIO_KIND[c.kind],
      ...(c.km && c.km > 0 ? { km: c.km } : {}),
      ...(c.minutes && c.minutes > 0 ? { minutes: c.minutes } : {}),
      source: 'hevy' as const,
    })),
  });
  if (input.remember && Object.keys(input.remember).length) {
    await patchSettings((s) => ({ hevyNames: { ...(s.hevyNames ?? {}), ...input.remember } }));
  }
  return saved.session;
}
