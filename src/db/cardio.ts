import type { DayKey } from '../domain/dates';
import { fillCardio, stepsOfCardio, type CardioEntry } from '../domain/cardio';
import { db, uid } from './db';

export type CardioInput = Omit<CardioEntry, 'id' | 'steps' | 'at' | 'source'> & { id?: string; at?: number; source?: CardioEntry['source'] };

/**
 * Brings a day's steps in line with its cardio rows: `Day.steps` carries the treadmill's steps, and `Day.cardioSteps`
 * says how many of them there are, so a phone count (or the Health Bridge) is never counted twice. Runs after every
 * cardio change. Pass a transaction-free call; it opens its own.
 */
export async function applyCardioSteps(date: DayKey): Promise<number> {
  return db.transaction('rw', db.days, db.cardio, async () => {
    const rows = await db.cardio.where('date').equals(date).toArray();
    const sum = rows.reduce((n, r) => n + (r.steps ?? 0), 0);
    const day = await db.days.get(date);
    const had = day?.cardioSteps ?? 0;
    if (!day && sum === 0) return 0;
    if (day && had === sum) return sum;
    const base = Math.max(0, (day?.steps ?? 0) - had);
    const total = base + sum;
    const { cardioSteps: _drop, ...rest } = day ?? { date };
    // Taking the last cardio away from a day that had only cardio leaves the day with no steps logged, as before.
    const steps = total === 0 && (day?.steps === undefined || day.steps === had) ? undefined : total;
    await db.days.put({ ...rest, date, steps, ...(sum > 0 ? { cardioSteps: sum } : {}) });
    return sum;
  });
}

/** Saves one cardio entry (steps worked out from its distance or time and speed) and updates the day's steps. */
export async function saveCardio(input: CardioInput): Promise<CardioEntry> {
  const filled = fillCardio(input);
  const entry: CardioEntry = { ...filled, id: input.id ?? uid(), at: input.at ?? Date.now(), source: input.source ?? 'app', steps: stepsOfCardio(filled) || undefined };
  await db.cardio.put(entry);
  await applyCardioSteps(entry.date);
  return entry;
}

export async function deleteCardio(id: string): Promise<void> {
  const e = await db.cardio.get(id);
  if (!e) return;
  await db.cardio.delete(id);
  await applyCardioSteps(e.date);
}

/** Cardio logged in one session, oldest first. */
export async function cardioOfSession(sessionId: string): Promise<CardioEntry[]> {
  return (await db.cardio.where('sessionId').equals(sessionId).toArray()).sort((a, b) => a.at - b.at);
}
