// Logging a workout after it happened, and what Train shows from what was logged. Nothing here writes: a draft
// becomes a workout only through `draftWorkout`, and only sets the owner saved are in it.
import type { CardioDraft } from './cardio';
import { cardioFromDraft } from './cardio';
import { addDays, atOn, weekStart, type DayKey } from './dates';
import { unitFor } from './gym';
import { bandLevel, bottomOfRange, exerciseName, measured, measureOf, realSets, sidesFor, valueOfSet, type ExerciseDef } from './plan';
import type { SetEntry, Settings, Side, TrainingSession } from './types';
import type { ImportedSet, ImportedWorkout } from '../db/pastWorkout';

/** One or two exercises on their own: they count toward sets and volume, never as a workout or a lift to compare. */
export const QUICK = 'Extra';

export const workoutsOnly = <T extends Pick<TrainingSession, 'session'>>(sessions: T[]) => sessions.filter((s) => s.session !== QUICK);

export interface Slot {
  key: string;
  setNo: number;
  side: Side;
}

export interface SlotValue {
  kg?: string;
  val?: string;
  discomfort?: SetEntry['discomfort'];
  state?: 'done' | 'skip';
}

export interface LogDraft {
  date: DayKey;
  sessionId: string;
  ids: string[];
  /** Sets added beyond the plan's, per exercise. */
  extra: Record<string, number>;
  values: Record<string, SlotValue>;
  /** The exercise and set on screen. */
  ex: number;
  slot: number;
  notes?: string;
  flags?: string[];
  startMinutes?: number;
  durationMin?: number;
  cardio: CardioDraft[];
}

export function newDraft(date: DayKey, sessionId: string, ids: string[]): LogDraft {
  return { date, sessionId, ids, extra: {}, values: {}, ex: 0, slot: 0, cardio: [] };
}

export function slotsFor(ex: ExerciseDef, extra = 0): Slot[] {
  const sides = sidesFor(ex, undefined);
  return Array.from({ length: ex.sets + extra }, (_, i) => sides.map((side) => ({ key: `${ex.id}|${i + 1}|${side}`, setNo: i + 1, side }))).flat();
}

export const carriesLoad = (ex: Pick<ExerciseDef, 'load'>) => ex.load !== 'body' && ex.load !== 'band';

const LOAD = /^\d{1,4}(\.\d{1,3})?$/;
const COUNT = /^[1-9]\d{0,4}$/;

/** What is wrong with a set as typed, if anything. */
export function slotError(ex: ExerciseDef, v: SlotValue): 'blank' | 'kg' | 'val' | undefined {
  const kg = v.kg?.trim() ?? '';
  const val = v.val?.trim() ?? '';
  if (!val && !kg) return 'blank';
  if (carriesLoad(ex) && !LOAD.test(kg)) return 'kg';
  if (!COUNT.test(val)) return 'val';
  return undefined;
}

export const isDone = (ex: ExerciseDef, v: SlotValue | undefined) => v?.state === 'done' && !slotError(ex, v);

/** The sets of this exercise the last time it was done in a workout, oldest first. */
export function lastSetsOf(exId: string, sets: SetEntry[], sessions: TrainingSession[], upTo: DayKey): SetEntry[] {
  const ok = new Set(workoutsOnly(sessions).filter((s) => s.status === 'done' && s.date <= upTo).map((s) => s.id));
  const mine = realSets(sets).filter((s) => s.exerciseId === exId && !s.drop && ok.has(s.sessionId)).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
  const last = mine[mine.length - 1];
  return last ? mine.filter((s) => s.sessionId === last.sessionId) : [];
}

const sameSpot = (last: SetEntry[], slot: Slot) =>
  last.find((s) => s.setNo === slot.setNo && s.side === slot.side) ?? [...last].reverse().find((s) => s.side === slot.side) ?? last[last.length - 1];

export const typed = (s: SetEntry): SlotValue => ({ kg: s.loadKg === null ? '' : String(s.loadKg), val: String(valueOfSet(s) ?? '') });

/** What the fields start on: what you typed, else the same set last time, else the set before, else the plan. */
export function startValue(ex: ExerciseDef, slot: Slot, draft: LogDraft, last: SetEntry[]): SlotValue {
  const own = draft.values[slot.key];
  if (own && (own.kg !== undefined || own.val !== undefined)) return own;
  const before = slotsFor(ex, draft.extra[ex.id]).filter((s) => s.side === slot.side && s.setNo < slot.setNo).reverse().map((s) => draft.values[s.key]).find((v) => isDone(ex, v));
  const then = last.length ? sameSpot(last, slot) : undefined;
  if (then && then.setNo === slot.setNo && then.side === slot.side) return typed(then);
  if (before) return { kg: before.kg, val: before.val };
  if (then) return typed(then);
  return { kg: carriesLoad(ex) && ex.startKg !== undefined ? String(ex.startKg) : '', val: String(bottomOfRange(ex) ?? '') };
}

export const lastFor = (last: SetEntry[], slot: Slot) => (last.length ? sameSpot(last, slot) : undefined);

export const doneCount = (draft: LogDraft, exs: ExerciseDef[]) =>
  exs.reduce((n, ex) => n + slotsFor(ex, draft.extra[ex.id]).filter((s) => isDone(ex, draft.values[s.key])).length, 0);

/** The next set still to do, wrapping back to any jumped past. Undefined when every one is saved or skipped. */
export function nextOpen(draft: LogDraft, exs: ExerciseDef[]): { ex: number; slot: number } | undefined {
  const all = exs.flatMap((e, ex) => slotsFor(e, draft.extra[e.id]).map((s, slot) => ({ ex, slot, key: s.key })));
  const at = all.findIndex((x) => x.ex === draft.ex && x.slot === draft.slot);
  const hit = [...all.slice(at + 1), ...all.slice(0, at + 1)].find((x) => !draft.values[x.key]?.state);
  return hit && { ex: hit.ex, slot: hit.slot };
}

/** The draft as a workout to save. Undefined when no set and no cardio was saved. */
export function draftWorkout(
  draft: LogDraft,
  exs: ExerciseDef[],
  meta: { planName: string; planVersion?: string; place: 'home' | 'gym'; today: DayKey; now: number },
  settings: Pick<Settings, 'machineUnits' | 'planState'>,
): ImportedWorkout | undefined {
  const sets: ImportedSet[] = [];
  for (const ex of exs) {
    for (const slot of slotsFor(ex, draft.extra[ex.id])) {
      const v = draft.values[slot.key];
      if (!isDone(ex, v)) continue;
      const loadKg = carriesLoad(ex) ? Number(v!.kg) : null;
      const unit = loadKg === null ? undefined : unitFor(ex, settings);
      const band = bandLevel(ex, settings.planState);
      sets.push({ exerciseId: ex.id, exercise: exerciseName(ex, settings.planState), setNo: slot.setNo, side: slot.side, loadKg, ...(unit ? { loadUnit: unit } : {}), ...(band ? { band } : {}), ...(v!.discomfort ? { discomfort: v!.discomfort } : {}), ...measured(ex, Number(v!.val)) });
    }
  }
  const cardio = draft.cardio.flatMap((d) => cardioFromDraft(d) ?? []);
  if (!sets.length && !cardio.length) return undefined;
  // A time typed wins. Today's workout otherwise ends now; an earlier day's sits in the evening.
  const startedAt = draft.startMinutes !== undefined ? atOn(draft.date, draft.startMinutes) : draft.date === meta.today ? meta.now - (sets.length + 1) * 1000 - (draft.durationMin ?? 0) * 60_000 : undefined;
  return {
    date: draft.date, session: draft.sessionId, planName: meta.planName, ...(meta.planVersion ? { planVersion: meta.planVersion } : {}), place: meta.place,
    ...(startedAt !== undefined ? { startedAt } : {}), ...(draft.durationMin ? { durationMin: draft.durationMin } : {}),
    source: 'app', sets, cardio, ...(draft.notes ? { notes: draft.notes } : {}),
  };
}

/** Heavier first, then more reps; on an assisted machine less assist is heavier. */
export function heavier(a: SetEntry, b: SetEntry): number {
  const way = a.loadUnit?.startsWith('assist') ? -1 : 1;
  return way * ((b.loadKg ?? 0) - (a.loadKg ?? 0)) || (valueOfSet(b) ?? 0) - (valueOfSet(a) ?? 0);
}

/** Sides, machines, units and bands are never compared with one another. */
export const liftKey = (s: SetEntry) => `${s.exerciseId}|${s.side}|${s.loadUnit ?? ''}|${s.band ?? ''}`;

export interface Lift {
  key: string;
  /** The top set of each workout, oldest first. */
  tops: SetEntry[];
  last: SetEntry;
  best: SetEntry;
  /** The top set of the time before this one at the same load. */
  sameLoad?: SetEntry;
}

/** Every lift with its history, the one done most recently first. */
export function lifts(sets: SetEntry[], sessions: TrainingSession[]): Lift[] {
  const ok = new Set(workoutsOnly(sessions).filter((s) => s.status === 'done').map((s) => s.id));
  const by = new Map<string, Map<string, SetEntry>>();
  for (const s of realSets(sets).filter((x) => !x.drop && ok.has(x.sessionId)).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)) {
    const runs = by.get(liftKey(s)) ?? by.set(liftKey(s), new Map()).get(liftKey(s))!;
    const top = runs.get(s.sessionId);
    if (!top || heavier(s, top) < 0) runs.set(s.sessionId, s);
  }
  return [...by].map(([key, runs]) => {
    const tops = [...runs.values()];
    const last = tops[tops.length - 1];
    const best = tops.reduce((a, b) => (heavier(b, a) < 0 ? b : a));
    const sameLoad = tops.slice(0, -1).reverse().find((s) => s.loadKg === last.loadKg);
    return { key, tops, last, best, ...(sameLoad ? { sameLoad } : {}) };
  }).sort((a, b) => b.last.date.localeCompare(a.last.date) || b.last.at - a.last.at);
}

/** Working sets in each of the last four Monday weeks, oldest first; this week is last. */
export function setsByWeek(sets: SetEntry[], today: DayKey): { from: DayKey; n: number }[] {
  const real = realSets(sets).filter((s) => !s.drop);
  return [-21, -14, -7, 0].map((back) => {
    const from = addDays(weekStart(today), back);
    const to = addDays(from, 6);
    return { from, n: real.filter((s) => s.date >= from && s.date <= to).length };
  });
}

/** What the number counts, for a field's name. */
export const countWord = (ex: ExerciseDef) => ({ reps: 'Reps', seconds: 'Seconds', steps: 'Steps' })[measureOf(ex)];
