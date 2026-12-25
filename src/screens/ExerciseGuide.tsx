// One exercise (board 5): what it works, how to do it, your last loads, and what to swap it for.
import { patchSettings } from '../db/actions';
import { fmtDayMonth } from '../domain/format';
import { musclesOf } from '../domain/muscles';
import { allExercises, exerciseLibrary, targetText, valueOfSet, type ExerciseDef, type Guide, type PlanDef } from '../domain/plan';
import { cueFor, FAULTS, topFault } from '../domain/quality';
import { loadWords } from '../domain/setText';
import { lifts } from '../domain/trainLog';
import { MUSCLES, type MuscleId } from '../domain/types';
import { Field } from '../look/Page';
import { go, useRoute } from '../router';
import { useToast } from '../ui/Toasts';
import { Flat } from './train/Body';
import { TRAIN_HUE, TrainPage, useTrain } from './train/shared';

const PARTS: { key: Exclude<keyof Guide, 'faults'>; title: string }[] = [
  { key: 'setup', title: 'Set up' },
  { key: 'movement', title: 'The movement' },
  { key: 'breathing', title: 'Breathing' },
  { key: 'feel', title: 'Where you should feel it' },
  { key: 'stop', title: 'When to stop' },
  { key: 'progress', title: 'How it progresses' },
];
const SIDE = { L: 'Left side', R: 'Right side', both: '' };
const SHAPE: Partial<Record<string, MuscleId[]>> = { chest: ['chest'], biceps: ['biceps'], triceps: ['triceps'], forearm: ['forearms'], abs: ['abs'], quadriceps: ['quads'], hamstring: ['hamstrings'], gluteal: ['glutes'], calves: ['calves'], trapezius: ['upper-back'], 'upper-back': ['lats'] };
const WORDS: Record<MuscleId, string> = { chest: 'chest', 'upper-back': 'upper back', lats: 'lats', 'front-delts': 'front shoulders', 'side-delts': 'side shoulders', 'rear-delts': 'rear shoulders', biceps: 'biceps', triceps: 'triceps', forearms: 'forearms', abs: 'abs', glutes: 'glutes', quads: 'quads', hamstrings: 'hamstrings', calves: 'calves' };
const list = (ids: MuscleId[]) => {
  const w = MUSCLES.filter((m) => ids.includes(m)).map((m) => WORDS[m]);
  return w.length > 2 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w.join(' and ');
};

export function ExerciseGuidePage() {
  const { params } = useRoute();
  const t = useTrain();
  const toast = useToast();
  if (!t) return <TrainPage title="Exercise">{null}</TrainPage>;
  const id = params.get('ex') ?? '';
  const plan = t.plan;
  const pool = [...(plan ? allExercises(plan) : []), ...(t.settings.exerciseLibrary ?? []), ...exerciseLibrary()].filter((e, i, all) => all.findIndex((x) => x.id === e.id) === i);
  const mine = t.sets.filter((s) => s.exerciseId === id);
  // An exercise from Hevy or a quick log may only exist as its saved sets.
  const ex: ExerciseDef | undefined = pool.find((e) => e.id === id) ?? (mine.length ? { id, order: '', name: mine[0].exercise, sets: 0, load: 'stack' } : undefined);
  if (!ex) {
    return (
      <TrainPage title="Exercise">
        <p className="lk-pad">That exercise isn’t here.</p>
      </TrainPage>
    );
  }
  const worked = musclesOf(ex);
  const main = worked.primary;
  const mainColour = (key: string, side: 'Front' | 'Back') => {
    const here = key === 'deltoids' ? (side === 'Front' ? ['front-delts', 'side-delts'] : ['rear-delts', 'side-delts']) as MuscleId[] : SHAPE[key] ?? [];
    return here.some((m) => main.includes(m)) ? '#82b4ff' : here.some((m) => worked.secondary.includes(m)) ? '#24479c' : '#25334f';
  };
  const cue = cueFor(ex, mine);
  const fault = FAULTS.find((f) => f.id === topFault(mine));
  const g = ex.guide;
  const written = g && (PARTS.some((p) => g[p.key]?.trim()) || g.faults.some((f) => f.trim()));
  const ladders = lifts(mine, t.sessions);
  const inPlan = !!plan?.sessions.some((s) => s.exercises.some((e) => e.id === id));
  const used = new Set(plan?.sessions.filter((s) => s.exercises.some((e) => e.id === id)).flatMap((s) => s.exercises.map((e) => e.id)));
  const others = inPlan && main.length ? pool.filter((e) => !used.has(e.id) && musclesOf(e).primary.some((m) => main.includes(m))).slice(0, 4) : [];

  // A swap keeps the slot and its set count; the old exercise keeps its history.
  const swap = async (next: ExerciseDef) => {
    const before: PlanDef = t.settings.plan!;
    await patchSettings({
      plan: { ...before, sessions: before.sessions.map((s) => (s.exercises.some((e) => e.id === next.id) ? s : { ...s, exercises: s.exercises.map((e) => (e.id === id ? { ...next, order: e.order, sets: e.sets } : e)) })) },
    });
    toast({ text: `${next.name} is in your plan.`, action: { label: 'Undo', run: () => void patchSettings({ plan: before }) } });
    go('/guide', { ex: next.id }, { replace: true });
  };

  return (
    <TrainPage title={ex.name} sub={ex.sets ? (ex.steps ? `${ex.sets} × ${ex.steps[0]}–${ex.steps[1]} steps` : targetText(ex)) : undefined}>
      {(main.length > 0 || worked.secondary.length > 0) && (
        <div className="lk-pad tl-works">
          <Flat fill={mainColour} label={`Front and back of the body, with ${list([...main, ...worked.secondary])} lit`} />
          <p>Works {list(main) || list(worked.secondary)}{main.length && worked.secondary.length ? `. Also helps: ${list(worked.secondary)}` : ''}.</p>
        </div>
      )}
      <div className="tl-log-page">
        {cue && <div className="tl-last tl-col"><small>In the mirror</small><p>{cue}</p></div>}
        {written ? (
          <>
            {PARTS.filter((p) => g![p.key]?.trim()).map((p) => (
              <section key={p.key}><h3>{p.title}</h3><p>{g![p.key]}</p></section>
            ))}
            {g!.faults.some((f) => f.trim()) && (
              <section><h3>Faults to watch</h3><ul>{g!.faults.filter((f) => f.trim()).map((f) => <li key={f}>{f}</li>)}</ul></section>
            )}
          </>
        ) : (
          <p>No guide written for this one yet. Write it for your own room.</p>
        )}
        {fault && <p>Seen most lately: {fault.name.toLowerCase()}. {fault.cue}</p>}
        {inPlan && <button type="button" className="lk-btn" onClick={() => go('/plan', { ex: ex.id })}>{written ? 'Edit the guide' : 'Write the guide'}</button>}
      </div>
      {ladders.length > 0 && (
        <Field name="Your last loads" hue={TRAIN_HUE}>
          {ladders.map((l) => {
            const shown = l.tops.slice(-6).reverse();
            const top = Math.max(1, ...shown.map((s) => s.loadKg ?? valueOfSet(s) ?? 0));
            return (
              <div className="tl-ladder" key={l.key}>
                {l.last.side !== 'both' && <h3>{SIDE[l.last.side]}</h3>}
                {shown.map((s) => (
                  <div key={s.id}>
                    <span className="tl-rung" style={{ width: `${40 + ((s.loadKg ?? valueOfSet(s) ?? 0) / top) * 60}%` }}>{s.loadKg !== null ? loadWords(s.loadKg, s.loadUnit) : valueOfSet(s)}</span>
                    <small>{s.loadKg !== null ? `× ${valueOfSet(s)}, ` : ''}{fmtDayMonth(s.date)}</small>
                  </div>
                ))}
              </div>
            );
          })}
        </Field>
      )}
      {others.length > 0 && (
        <Field name="Swap it" hue={TRAIN_HUE}>
          {others.map((e) => (
            <div className="lk-ln" key={e.id}>
              <span>{e.name}</span>
              <button type="button" className="lk-btn" aria-label={`Swap in ${e.name}`} onClick={() => void swap(e)}>Swap</button>
            </div>
          ))}
          <small className="tl-note">Your sets for {ex.name} stay saved.</small>
        </Field>
      )}
    </TrainPage>
  );
}
