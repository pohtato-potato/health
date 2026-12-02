/**
 * Writes a checked Hevy workout: one TrainingSession and one SetEntry per set, the shape of the 2 Dec 2026 hand import.
 *
 * MERGE: the section B/C branch brings a `saveImportedWorkout` helper in `src/db/`, a `cardio` table and
 * `src/db/lateHooks.ts` (late credit, D). When it lands, `saveHevyWorkout` below becomes a call to that helper,
 * `cardioNote` goes (cardio rows become `cardio` entries with source 'hevy'), and the late-credit hook runs for `date`
 * after the save. Until then the sets and the session are written here with Dexie and cardio is appended to the notes.
 */
import { db, uid } from '../../db/db';
import { patchSettings } from '../../db/actions';
import type { DayKey } from '../dates';
import type { LoadUnit, SetEntry, TrainingSession } from '../types';
import type { LoadKind } from '../plan';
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

/** "Treadmill 1 km, 20 min", for the session notes until the cardio table exists. */
export function cardioNote(c: HevyCardio): string {
  const bits = [c.km ? `${Number(c.km.toFixed(2))} km` : '', c.minutes ? `${Number(c.minutes.toFixed(1))} min` : ''].filter(Boolean);
  return bits.length ? `${c.name || c.kind} ${bits.join(', ')}` : c.name || c.kind;
}

/** A workout already saved for this date and start minute (a repeat of the same screenshot). */
export async function findDuplicate(date: DayKey, startTime: string): Promise<TrainingSession | undefined> {
  const at = startMs(date, startTime);
  const same = await db.sessions.where('date').equals(date).toArray();
  return same.find((s) => Math.abs(s.startedAt - at) < 60_000);
}

export async function saveHevyWorkout(input: HevySaveInput): Promise<TrainingSession> {
  const startedAt = startMs(input.date, input.startTime);
  const endedAt = startedAt + Math.max(1, input.minutes) * 60_000;
  const id = uid();
  const lifted = input.exercises.filter((e) => e.sets.length > 0);
  const total = lifted.reduce((n, e) => n + e.sets.length, 0);
  const noteParts = ['From Hevy', ...input.cardio.map(cardioNote)];

  const session: TrainingSession = {
    id,
    date: input.date,
    session: input.session,
    planName: input.planName,
    ...(input.planVersion ? { planVersion: input.planVersion } : {}),
    startedAt,
    endedAt,
    status: 'done',
    short: false,
    exercises: [...new Set(lifted.map((e) => e.exerciseId))],
    place: 'gym',
    notes: noteParts.join(' · '),
    flags: [],
    source: 'hevy',
  };

  const rows: SetEntry[] = [];
  let i = 0;
  for (const ex of lifted) {
    for (const s of [...ex.sets].sort((a, b) => a.setNo - b.setNo)) {
      const unit = loadUnitOf(ex.load);
      rows.push({
        id: uid(),
        sessionId: id,
        date: input.date,
        session: input.session,
        exerciseId: ex.exerciseId,
        exercise: ex.name,
        setNo: s.setNo,
        side: 'both',
        loadKg: s.loadKg,
        ...(s.seconds !== undefined ? { seconds: s.seconds } : { reps: s.reps ?? 0 }),
        ...(unit && s.loadKg !== null ? { loadUnit: unit } : {}),
        at: Math.round(startedAt + ((i + 0.5) * (endedAt - startedAt)) / total),
      });
      i++;
    }
  }

  await db.transaction('rw', db.sessions, db.sets, async () => {
    await db.sessions.put(session);
    await db.sets.bulkPut(rows);
  });
  if (input.remember && Object.keys(input.remember).length) {
    await patchSettings((s) => ({ hevyNames: { ...(s.hevyNames ?? {}), ...input.remember } }));
  }
  return session;
}
