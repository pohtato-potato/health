import { atOn, dayOfLogging, type DayKey } from '../domain/dates';
import type { LoadUnit, SetEntry, Side, TrainingSession } from '../domain/types';
import { applyCardioSteps, saveCardio, type CardioInput } from './cardio';
import { db, uid } from './db';
import { marksForImported } from '../domain/importMarks';
import { afterLateSession } from './lateHooks';
import type { CardioEntry } from '../domain/cardio';

/** One set of a workout being saved after the fact. */
export interface ImportedSet {
  exerciseId: string;
  /** The name at the time. */
  exercise: string;
  loadKg: number | null;
  loadUnit?: LoadUnit;
  reps?: number;
  seconds?: number;
  steps?: number;
  side?: Side;
  band?: string;
}

export interface ImportedWorkout {
  date: DayKey;
  /** The plan session it was (its id), or the id of a one-off such as "Other gym workout". */
  session: string;
  planName: string;
  planVersion?: string;
  place: 'home' | 'gym';
  /** Minutes after midnight when it began; default 18:00. Real times (ms since epoch) win when given. */
  startMinutes?: number;
  startedAt?: number;
  /** How long it took, when known. */
  durationMin?: number;
  notes?: string;
  source?: 'app' | 'hevy';
  /** Sets in the order done; set numbers are counted per exercise. */
  sets: ImportedSet[];
  cardio?: Omit<CardioInput, 'date' | 'sessionId'>[];
}

export interface SavedWorkout {
  session: TrainingSession;
  sets: SetEntry[];
  cardio: CardioEntry[];
}

/**
 * Writes one done session with its sets and cardio rows for a given date: the past-workout log, and the Hevy reader.
 * Late code (Football's replay) is told afterwards when the date is before today (see lateHooks.ts).
 * `source` marks where it came from; nothing is checked against the plan.
 */
export async function saveImportedWorkout(w: ImportedWorkout, now = Date.now()): Promise<SavedWorkout> {
  const id = uid();
  const startedAt = w.startedAt ?? atOn(w.date, w.startMinutes ?? 18 * 60);
  const endedAt = w.durationMin ? startedAt + Math.round(w.durationMin * 60_000) : undefined;
  const exercises = [...new Set(w.sets.map((s) => s.exerciseId))];
  const counts = new Map<string, number>();
  const sets: SetEntry[] = w.sets.map((s, i) => {
    const setNo = (counts.get(s.exerciseId) ?? 0) + 1;
    counts.set(s.exerciseId, setNo);
    return {
      id: uid(), sessionId: id, date: w.date, session: w.session, exerciseId: s.exerciseId, exercise: s.exercise, setNo, side: s.side ?? 'both',
      loadKg: s.loadKg, ...(s.loadUnit ? { loadUnit: s.loadUnit } : {}), ...(s.band ? { band: s.band } : {}),
      ...(s.reps !== undefined ? { reps: s.reps } : {}), ...(s.seconds !== undefined ? { seconds: s.seconds } : {}), ...(s.steps !== undefined ? { steps: s.steps } : {}),
      at: startedAt + (i + 1) * 1000,
    };
  });
  // Marks against what was logged before this session, as the live runner writes them.
  const earlier = exercises.length ? (await db.sets.where('exerciseId').anyOf(exercises).toArray()).filter((x) => x.sessionId !== id && (x.date < w.date || (x.date === w.date && x.at < startedAt))) : [];
  marksForImported(sets, earlier).forEach((mark, i) => { if (mark) sets[i].mark = mark; });
  const session: TrainingSession = {
    id, date: w.date, session: w.session, planName: w.planName, ...(w.planVersion ? { planVersion: w.planVersion } : {}),
    startedAt, ...(endedAt ? { endedAt } : {}), importedAt: now, status: 'done', short: false, exercises, place: w.place,
    ...(w.notes ? { notes: w.notes } : {}), source: w.source ?? 'app',
  };
  await db.transaction('rw', db.sessions, db.sets, async () => {
    await db.sessions.put(session);
    if (sets.length) await db.sets.bulkPut(sets);
  });
  const cardio: CardioEntry[] = [];
  for (const c of w.cardio ?? []) cardio.push(await saveCardio({ ...c, date: w.date, sessionId: id, at: c.at ?? startedAt + 60_000, source: c.source ?? w.source ?? 'app' }));
  await applyCardioSteps(w.date);
  if (w.date < dayOfLogging(now)) await afterLateSession(w.date);
  return { session, sets, cardio };
}
