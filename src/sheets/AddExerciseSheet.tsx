import { useState } from 'react';
import { patchSession, patchSettings } from '../db/actions';
import { db } from '../db/db';
import { useActiveSession, useSettings } from '../db/hooks';
import { allExercises, findSession, targetText, type ExerciseDef } from '../domain/plan';
import { addExercise, makeExercise, type NewExercise } from '../domain/planEdit';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { SwitchRow } from '../ui/controls';
import { useToast } from '../ui/Toasts';
import { closeSheet } from '../router';
import { NewExerciseForm } from './NewExerciseForm';

/**
 * "+ Add an exercise" in a running session: one from the plan, one used before (the library), or a new one.
 * "Keep it in this workout" also writes it into the workout in the plan.
 */
export function AddExerciseSheet() {
  const session = useActiveSession();
  const settings = useSettings();
  const toast = useToast();
  const [making, setMaking] = useState(false);
  const [keep, setKeep] = useState(false);
  if (!session || !settings?.plan) return <Sheet title="Add an exercise">{null}</Sheet>;
  const plan = settings.plan;
  const library = settings.exerciseLibrary ?? [];
  const here = new Set(session.exercises);
  const inPlan = allExercises(plan);
  const planIds = new Set(inPlan.map((e) => e.id));
  const fromPlan = inPlan.filter((e) => !here.has(e.id));
  const fromLibrary = library.filter((e) => !here.has(e.id) && !planIds.has(e.id));
  const workout = findSession(plan, session.session);

  const add = async (ex: ExerciseDef, canKeep: boolean) => {
    await patchSession(session.id, { exercises: [...session.exercises, ex.id] });
    if (keep && canKeep && workout) {
      await patchSettings((s) => (s.plan ? { plan: { ...s.plan, sessions: s.plan.sessions.map((x) => (x.id === workout.id && !x.exercises.some((e) => e.id === ex.id) ? addExercise(x, ex) : x)) } } : {}));
    }
    toast({ text: `${ex.name} added`, sub: keep && canKeep && workout ? `Kept in ${workout.name}.` : 'For this session.' });
    closeSheet();
  };
  const make = async (input: NewExercise) => {
    const used = (await db.sets.orderBy('exerciseId').uniqueKeys()) as string[];
    const ex = makeExercise(input, [...inPlan.map((e) => e.id), ...library.map((e) => e.id), ...used]);
    await patchSettings((s) => ({ exerciseLibrary: [...(s.exerciseLibrary ?? []), ex] }));
    await add(ex, true);
  };
  const row = (e: ExerciseDef, canKeep: boolean) => (
    <button key={e.id} type="button" className="li" onClick={() => void add(e, canKeep)}>
      <span className="s">
        <span>{e.name}</span>
        <small>{targetText(e)}</small>
      </span>
      <Icon name="right" size={16} stroke={1.8} color="var(--dim)" />
    </button>
  );
  return (
    <Sheet title="Add an exercise" sub={workout ? `To ${workout.name}, tonight` : 'Tonight'} tall>
      {workout && (
        <div className="list">
          <SwitchRow title="Keep it in this workout" sub={`Also adds it to ${workout.name} in your plan`} checked={keep} onChange={setKeep} />
        </div>
      )}
      {making ? (
        <NewExerciseForm onMake={(e) => void make(e)} label="Make it and add it" />
      ) : (
        <button type="button" className="btn lg block" onClick={() => setMaking(true)}>
          Make a new exercise
        </button>
      )}
      {!making && fromLibrary.length > 0 && (
        <>
          <div className="lbl">Used before</div>
          <div className="list">{fromLibrary.map((e) => row(e, true))}</div>
        </>
      )}
      {!making && fromPlan.length > 0 && (
        <>
          <div className="lbl">From your plan</div>
          <div className="list">{fromPlan.map((e) => row(e, false))}</div>
        </>
      )}
    </Sheet>
  );
}
