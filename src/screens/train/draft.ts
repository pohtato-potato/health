// The logger's half-typed workout, kept on the phone so a reload or a closed app loses nothing. It is not saved
// data: nothing reads it but the logger, and it becomes a workout only when the owner finishes.
import { allExercises, buildSession, exerciseLibrary, findExercise, type ExerciseDef, type PlanDef } from '../../domain/plan';
import type { LogDraft } from '../../domain/trainLog';
import type { Day, TrainingSession, BodyEntry } from '../../domain/types';
import { pendingSwaps } from '../../state/derived';

const key = (sessionId: string) => `health.log:${sessionId}`;

export function loadDraft(sessionId: string): LogDraft | undefined {
  try {
    const d = JSON.parse(localStorage.getItem(key(sessionId)) ?? 'null') as LogDraft | null;
    return d && Array.isArray(d.ids) && d.values ? d : undefined;
  } catch {
    return undefined;
  }
}

export function keepDraft(d: LogDraft): void {
  try {
    localStorage.setItem(key(d.sessionId), JSON.stringify(d));
  } catch (e) {
    console.error('draft', e);
  }
}

export function dropDraft(sessionId: string): void {
  try {
    localStorage.removeItem(key(sessionId));
  } catch {
    /* nothing to drop */
  }
}

/** The exercises on the logger: the ones the draft holds, else the plan's workout with any joint swaps. */
export function draftExercises(plan: PlanDef, draft: LogDraft, t: { sessions: TrainingSession[]; days: Day[]; body: BodyEntry[] }): ExerciseDef[] {
  if (draft.ids.length) return draft.ids.map((id) => findExercise(plan, id) ?? [...allExercises(plan), ...exerciseLibrary()].find((e) => e.id === id)).filter((e): e is ExerciseDef => !!e);
  const swaps = pendingSwaps(plan, t.sessions, t.days, t.body).filter((s) => s.flag.swap?.session === draft.sessionId);
  return buildSession(plan, draft.sessionId, { swaps });
}
