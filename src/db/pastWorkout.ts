import { atOn, dayOfLogging, type DayKey } from '../domain/dates';
import type { LoadUnit, SetEntry, Side, TrainingSession } from '../domain/types';
import { applyCardioSteps, saveCardio, type CardioInput } from './cardio';
import { discardSession } from './actions';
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
  discomfort?: SetEntry['discomfort'];
  /** Its set number, when the logger knows it (left and right share one). Counted per exercise otherwise. */
  setNo?: number;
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
    const setNo = s.setNo ?? (counts.get(s.exerciseId) ?? 0) + 1;
    counts.set(s.exerciseId, setNo);
    return {
      id: uid(), sessionId: id, date: w.date, session: w.session, exerciseId: s.exerciseId, exercise: s.exercise, setNo, side: s.side ?? 'both',
      loadKg: s.loadKg, ...(s.loadUnit ? { loadUnit: s.loadUnit } : {}), ...(s.band ? { band: s.band } : {}), ...(s.discomfort ? { discomfort: s.discomfort } : {}),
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

/** Marks of one saved workout worked out again, after one of its sets was put right, added or removed. */
export async function remarkWorkout(sessionId: string): Promise<void> {
  const mine = (await db.sets.where('sessionId').equals(sessionId).toArray()).sort((a, b) => a.at - b.at);
  if (!mine.length) return;
  const session = await db.sessions.get(sessionId);
  const startedAt = session?.startedAt ?? mine[0].at;
  const earlier = (await db.sets.where('exerciseId').anyOf([...new Set(mine.map((s) => s.exerciseId))]).toArray())
    .filter((x) => x.sessionId !== sessionId && (x.date < mine[0].date || (x.date === mine[0].date && x.at < startedAt)));
  const marks = marksForImported(mine, earlier);
  await db.sets.bulkPut(mine.map((s, i) => {
    const { mark: _old, ...rest } = s;
    return marks[i] ? { ...rest, mark: marks[i] } : rest;
  }));
}

/** Takes a saved workout off the phone and hands back everything that was on it, so it can be put back. */
export async function removeWorkout(sessionId: string): Promise<SavedWorkout | undefined> {
  const session = await db.sessions.get(sessionId);
  if (!session) return undefined;
  const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
  const cardio = await db.cardio.where('sessionId').equals(sessionId).toArray();
  await discardSession(sessionId);
  return { session, sets, cardio };
}

export async function restoreWorkout(w: SavedWorkout): Promise<void> {
  await db.transaction('rw', db.sessions, db.sets, db.cardio, async () => {
    await db.sessions.put(w.session);
    await db.sets.bulkPut(w.sets);
    await db.cardio.bulkPut(w.cardio);
  });
  for (const d of new Set(w.cardio.map((c) => c.date))) await applyCardioSteps(d);
}
