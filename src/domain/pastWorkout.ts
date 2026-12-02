import { cardioFromDraft, type CardioDraft } from './cardio';
import { addDays, type DayKey } from './dates';
import { measured, type ExerciseDef, type Place } from './plan';
import type { LoadUnit } from './types';
import type { ImportedWorkout } from '../db/pastWorkout';

/** How far back a workout can be logged after the fact. */
export const PAST_DAYS = 14;

/** A date from 14 days back up to today. */
export function pastDateOk(date: DayKey, today: DayKey): boolean {
  return date <= today && date >= addDays(today, -PAST_DAYS);
}

export interface PastRow {
  ex: ExerciseDef;
  /** One entry per set: the load and the reps (or seconds, or steps) done. A blank set is left out. */
  sets: { kg?: number; value?: number }[];
}

export interface PastForm {
  date: DayKey;
  sessionId: string;
  planName: string;
  planVersion?: string;
  place: Place;
  startMinutes?: number;
  durationMin?: number;
  rows: PastRow[];
  cardio: CardioDraft[];
}

/** The exercises of the chosen workout, each with its planned number of blank sets. */
export function blankRows(exs: ExerciseDef[]): PastRow[] {
  return exs.map((ex) => ({ ex, sets: Array.from({ length: ex.sets }, () => ({})) }));
}

/**
 * The form as a workout to save. Sets with nothing counted are dropped; bodyweight and band sets carry no load.
 * Undefined when there is nothing to save. `unitOf` says what a gym load number means for an exercise.
 */
export function pastWorkoutOf(f: PastForm, unitOf: (ex: ExerciseDef) => LoadUnit | undefined = () => undefined): ImportedWorkout | undefined {
  const sets: ImportedWorkout['sets'] = [];
  for (const row of f.rows) {
    const carries = row.ex.load !== 'body' && row.ex.load !== 'band';
    for (const s of row.sets) {
      if (!s.value || s.value <= 0) continue;
      const unit = carries && s.kg !== undefined ? unitOf(row.ex) : undefined;
      sets.push({ exerciseId: row.ex.id, exercise: row.ex.name, loadKg: carries && s.kg !== undefined ? s.kg : null, ...(unit ? { loadUnit: unit } : {}), ...measured(row.ex, s.value) });
    }
  }
  const cardio = f.cardio.flatMap((d) => cardioFromDraft(d) ?? []);
  if (!sets.length && !cardio.length) return undefined;
  return {
    date: f.date, session: f.sessionId, planName: f.planName, ...(f.planVersion ? { planVersion: f.planVersion } : {}), place: f.place,
    ...(f.startMinutes !== undefined ? { startMinutes: f.startMinutes } : {}), ...(f.durationMin ? { durationMin: f.durationMin } : {}),
    source: 'app', sets, cardio,
  };
}
