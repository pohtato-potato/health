// Logging after the workout (board 5): one set at a time, last time beside it.
import { useEffect, useId, useState } from 'react';
import { patchSession, patchSettings } from '../../db/actions';
import { db } from '../../db/db';
import { saveImportedWorkout } from '../../db/pastWorkout';
import { emptyCardio } from '../../domain/cardio';
import { addDays } from '../../domain/dates';
import { fmtDayMonth } from '../../domain/format';
import { loadStep, unitFor, unitLabel } from '../../domain/gym';
import { allExercises, exerciseLibrary, placeOfSession, valueOfSet, type ExerciseDef, type PlanDef } from '../../domain/plan';
import { PAST_DAYS, pastDateOk } from '../../domain/pastWorkout';
import { makeExercise, type NewExercise } from '../../domain/planEdit';
import { loadWords } from '../../domain/setText';
import { carriesLoad, countWord, doneCount, draftWorkout, isDone, lastFor, lastSetsOf, newDraft, nextOpen, QUICK, slotError, slotsFor, startValue, type LogDraft, type SlotValue } from '../../domain/trainLog';
import { suggestNext, stepWeight, weekOf } from '../../domain/trainWeek';
import { go, useRoute } from '../../router';
import { nextUp } from '../../state/derived';
import { CardioFields } from '../../sheets/CardioFields';
import { NewExerciseForm } from '../../sheets/NewExerciseForm';
import { TimeTile, IntField } from '../../ui/controls';
import { useToast } from '../../ui/Toasts';
import { draftExercises, dropDraft, keepDraft, loadDraft } from './draft';
import { nSets, PainChips, sessionName, TrainPage, useTrain } from './shared';

/** What the receipt needs to take a save back. */
export const UNDO_KEY = 'health.log.undo';
const SIDE = { L: ', left', R: ', right', both: '' };

type Data = NonNullable<ReturnType<typeof useTrain>>;

export function LogScreen() {
  const t = useTrain();
  const { params } = useRoute();
  if (!t) return <TrainPage title="Log a workout">{null}</TrainPage>;
  const plan = t.plan;
  if (!plan) {
    return (
      <TrainPage title="Log a workout">
        <div className="lk-pad tl-col">
          <p>Add a plan first.</p>
          <button type="button" className="lk-btn main" onClick={() => go('/plan')}>Add a plan</button>
        </div>
      </TrainPage>
    );
  }
  let sid = params.get('s');
  if (!sid) {
    const done = t.sessions.filter((s) => s.status === 'done' && s.session !== QUICK);
    sid = suggestNext(plan, weekOf(plan, done, t.today), done, (place) => nextUp(t.settings, done, t.sets, t.days, false, place, t.body)?.sessionId ?? plan.sessions[0].id);
  }
  return <Logger key={sid} t={t} plan={plan} sid={sid} />;
}

function Logger({ t, plan, sid }: { t: Data; plan: PlanDef; sid: string }) {
  const toast = useToast();
  const { settings, sets, sessions, today } = t;
  const [draft, setDraft] = useState<LogDraft>(() => {
    const kept = loadDraft(sid);
    // A draft from too long ago would save to a day that can no longer be logged: it starts on today instead.
    return kept ? { ...kept, date: pastDateOk(kept.date, today) ? kept.date : today } : newDraft(today, sid, []);
  });
  const [error, setError] = useState<'blank' | 'kg' | 'val'>();
  const [picking, setPicking] = useState(false);
  const [making, setMaking] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (Object.keys(draft.values).length || draft.ids.length || draft.cardio.length) keepDraft(draft);
  }, [draft]);

  const quick = sid === QUICK;
  const exs = draftExercises(plan, draft, t);
  const title = quick ? 'Log an exercise' : sessionName(plan, sid);
  const change = (next: LogDraft) => {
    setDraft(next);
    setError(undefined);
  };
  const at = Math.min(draft.ex, Math.max(0, exs.length - 1));
  const ex = exs[at] as ExerciseDef | undefined;
  const count = doneCount(draft, exs);
  const canSave = count > 0 || draft.cardio.length > 0;

  const finish = async (d: LogDraft) => {
    if (saving) return;
    const place = quick ? 'gym' : placeOfSession(plan, sid);
    const work = draftWorkout(d, exs, { planName: plan.name, planVersion: plan.planVersion, place, today, now: Date.now() }, settings);
    if (!work) {
      toast({ text: 'No sets saved yet. Save one first.' });
      return;
    }
    setSaving(true);
    try {
      const saved = await saveImportedWorkout(work);
      if (d.flags?.length) await patchSession(saved.session.id, { flags: d.flags });
      try {
        localStorage.setItem(UNDO_KEY, JSON.stringify({ id: saved.session.id, draft: d }));
      } catch {
        /* the save stands; only the one-tap undo is lost */
      }
      dropDraft(sid);
      go('/session/done', { id: saved.session.id }, { replace: true });
    } catch (e) {
      console.error('log save', e);
      toast({ text: 'Could not save that workout. Your sets are still here.' });
      setSaving(false);
    }
  };

  const addEx = (made: ExerciseDef) => {
    const ids = exs.map((e) => e.id);
    change({ ...draft, ids: [...ids, made.id], ex: ids.length, slot: 0 });
    setPicking(false);
    setMaking(false);
  };
  const makeNew = async (input: NewExercise) => {
    const used = (await db.sets.orderBy('exerciseId').uniqueKeys()) as string[];
    const made = makeExercise(input, [...allExercises(plan).map((e) => e.id), ...exerciseLibrary().map((e) => e.id), ...used]);
    await patchSettings((s) => ({ exerciseLibrary: [...(s.exerciseLibrary ?? []), made] }));
    addEx(made);
  };
  const startOver = () => {
    const was = draft;
    dropDraft(sid);
    change(newDraft(draft.date, sid, []));
    toast({ text: 'Cleared.', action: { label: 'Undo', run: () => { keepDraft(was); setDraft(was); } } });
  };

  const have = new Set(exs.map((e) => e.id));
  const pool = [...allExercises(plan), ...exerciseLibrary()].filter((e, i, all) => !have.has(e.id) && all.findIndex((x) => x.id === e.id) === i);
  const picker = (
    <div className="tl-col">
      {making ? (
        <NewExerciseForm onMake={(e) => void makeNew(e)} label="Make it and add it" />
      ) : (
        <>
          <label className="tl-field">
            <span>Choose an exercise</span>
            <select value="" onChange={(e) => { const hit = pool.find((x) => x.id === e.target.value); if (hit) addEx(hit); }}>
              <option value="">Choose one</option>
              {pool.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
          <button type="button" className="lk-btn" onClick={() => setMaking(true)}>Make a new exercise</button>
        </>
      )}
    </div>
  );

  const when = (
    <label className="tl-field">
      <span>Day</span>
      <input type="date" min={addDays(today, -PAST_DAYS)} max={today} value={draft.date} onChange={(e) => e.target.value && pastDateOk(e.target.value, today) && change({ ...draft, date: e.target.value })} />
    </label>
  );

  if (!ex) {
    return (
      <TrainPage title={title} sub={draft.date === today ? 'Today' : fmtDayMonth(draft.date)}>
        <div className="lk-pad tl-col">
          {when}
          {!quick && <p>{title} has no exercises yet. Add one.</p>}
          {picker}
        </div>
      </TrainPage>
    );
  }

  const slots = slotsFor(ex, draft.extra[ex.id]);
  const index = Math.min(draft.slot, slots.length - 1);
  const slot = slots[index];
  const last = lastSetsOf(ex.id, sets, sessions, draft.date);
  const then = lastFor(last, slot);
  const value = startValue(ex, slot, draft, last);
  const unit = unitLabel(ex.load, unitFor(ex, settings));
  const setValue = (patch: SlotValue) => change({ ...draft, values: { ...draft.values, [slot.key]: { ...value, ...patch } } });
  const bump = (field: 'kg' | 'val', dir: -1 | 1) => {
    const cur = Number(value[field]) || 0;
    let next = cur + dir;
    if (field === 'kg') {
      // Dumbbells step through the ones owned; a machine by its own jump.
      const owned = value[field] ? stepWeight(ex, cur, dir, settings) : null;
      next = owned ?? (value[field] ? cur + dir * loadStep(ex.load, unitFor(ex, settings)) : loadStep(ex.load, unitFor(ex, settings)));
    }
    setValue({ [field]: String(Math.max(field === 'kg' ? 0 : 1, Math.round(next * 1000) / 1000)) });
  };
  const stored = draft.values[slot.key];
  const prev = slots.slice(0, index).reverse().find((s) => s.side === slot.side && isDone(ex, draft.values[s.key]));
  const forward = (d: LogDraft) => {
    const next = nextOpen(d, exs);
    if (next) {
      change({ ...d, ...next });
      window.scrollTo(0, 0);
    } else {
      setDraft(d);
      void finish(d);
    }
  };
  const save = () => {
    const bad = slotError(ex, value);
    if (bad) return setError(bad);
    forward({ ...draft, ex: at, slot: index, values: { ...draft.values, [slot.key]: { ...value, state: 'done' } } });
  };
  const skip = () => forward({ ...draft, ex: at, slot: index, values: { ...draft.values, [slot.key]: { ...value, state: 'skip' } } });
  const unsave = () => change({ ...draft, values: { ...draft.values, [slot.key]: { kg: value.kg, val: value.val, discomfort: value.discomfort } } });
  const isLast = !nextOpen({ ...draft, ex: at, slot: index, values: { ...draft.values, [slot.key]: { state: 'done' } } }, exs);
  const setName = `${slot.setNo}${SIDE[slot.side]}`;

  return (
    <TrainPage title={title} sub={`Exercise ${at + 1} of ${exs.length}${draft.date === today ? '' : `, ${fmtDayMonth(draft.date)}`}`}>
      <div className="tl-log-page">
        <h2 className="tl-exname">{ex.name}</h2>
        <div className="tl-setr" role="group" aria-label="Sets">
          {slots.map((s, i) => {
            const v = draft.values[s.key];
            return (
              <button type="button" className="lk-btn" key={s.key} aria-pressed={i === index} onClick={() => change({ ...draft, ex: at, slot: i })}>
                Set {s.setNo}{s.side === 'both' ? '' : ` ${s.side}`}{isDone(ex, v) ? ' ✓' : v?.state === 'skip' ? <small>skipped</small> : ''}
              </button>
            );
          })}
        </div>
        <div className="tl-last">
          <span>
            <small>{then ? `Last time, ${fmtDayMonth(then.date)}` : 'Starting point, from your plan'}</small>
            <b>{then ? `${then.loadKg !== null ? `${loadWords(then.loadKg, then.loadUnit)} × ` : ''}${valueOfSet(then) ?? 0}` : `${value.kg ? `${value.kg} ${unit} × ` : ''}${value.val || '?'}`}</b>
          </span>
          {prev ? (
            <button type="button" className="lk-btn" onClick={() => setValue({ kg: draft.values[prev.key].kg, val: draft.values[prev.key].val })}>Same as set {prev.setNo}</button>
          ) : then ? (
            <button type="button" className="lk-btn" onClick={() => setValue({ kg: then.loadKg === null ? '' : String(then.loadKg), val: String(valueOfSet(then) ?? '') })}>Same as last time</button>
          ) : null}
        </div>
        {carriesLoad(ex) && (
          <Stepper label={`Load in ${unit}`} less="Less load" more="More load" value={value.kg ?? ''} mode="decimal" onBump={(d) => bump('kg', d)} onType={(kg) => setValue({ kg })} error={error === 'kg' ? 'Load needs a number, like 35 or 37.5.' : undefined} />
        )}
        <Stepper label={countWord(ex)} less={`Fewer ${countWord(ex).toLowerCase()}`} more={`More ${countWord(ex).toLowerCase()}`} value={value.val ?? ''} mode="numeric" onBump={(d) => bump('val', d)} onType={(val) => setValue({ val })} error={error === 'val' ? `${countWord(ex)} need a whole number.` : undefined} />
        <PainChips value={value.discomfort} onChange={(discomfort) => setValue({ discomfort })} />
        {error === 'blank' && <p className="tl-err" role="alert">Set {setName} is blank. Fill it in, or skip it.</p>}
        <button type="button" className="lk-btn main tl-blue" disabled={saving} onClick={save}>{isLast ? 'Save the last set' : `Save set ${setName}`}</button>
        {stored?.state === 'done' ? (
          <button type="button" className="lk-btn" onClick={unsave}>Take set {setName} back off</button>
        ) : (
          <button type="button" className="lk-btn" disabled={saving} onClick={skip}>Skip set {setName}</button>
        )}
        {canSave && <button type="button" className="lk-btn tl-finish" disabled={saving} onClick={() => void finish(draft)}>{saving ? 'Saving…' : `Finish workout, ${nSets(count)}`}</button>}

        <div className="lk-pair">
          <button type="button" className="lk-btn" disabled={at === 0} onClick={() => change({ ...draft, ex: at - 1, slot: 0 })}>Previous exercise</button>
          <button type="button" className="lk-btn" disabled={at >= exs.length - 1} onClick={() => change({ ...draft, ex: at + 1, slot: 0 })}>Next exercise</button>
        </div>
        <button type="button" className="lk-btn" onClick={() => change({ ...draft, ex: at, slot: slots.length, extra: { ...draft.extra, [ex.id]: (draft.extra[ex.id] ?? 0) + 1 } })}>Add a set</button>
        {picking ? picker : <button type="button" className="lk-btn" onClick={() => setPicking(true)}>Add another exercise</button>}

        <details className="tl-more" open={draft.date !== today || draft.cardio.length > 0 || undefined}>
          <summary>Day, time and cardio</summary>
          <div className="tl-col">
            {when}
            <TimeTile label="Started (optional)" minutes={draft.startMinutes} onChange={(startMinutes) => change({ ...draft, startMinutes })} />
            <label className="tl-field">
              <span>Minutes (optional)</span>
              <IntField value={draft.durationMin} onChange={(durationMin) => change({ ...draft, durationMin })} label="How long it took, in minutes" />
            </label>
            {draft.cardio.map((c, i) => (
              <div key={i} className="tl-col">
                <CardioFields value={c} onChange={(d) => change({ ...draft, cardio: draft.cardio.map((x, j) => (j === i ? d : x)) })} />
                <button type="button" className="lk-btn" onClick={() => change({ ...draft, cardio: draft.cardio.filter((_, j) => j !== i) })}>Remove this cardio</button>
              </div>
            ))}
            <button type="button" className="lk-btn" onClick={() => change({ ...draft, cardio: [...draft.cardio, emptyCardio()] })}>Add cardio</button>
          </div>
        </details>
        {Object.keys(draft.values).length > 0 && <button type="button" className="tl-quiet" onClick={startOver}>Start over</button>}
      </div>
    </TrainPage>
  );
}

export function Stepper({ label, less, more, value, mode, onBump, onType, error }: { label: string; less: string; more: string; value: string; mode: 'decimal' | 'numeric'; onBump: (d: -1 | 1) => void; onType: (v: string) => void; error?: string }) {
  // The words point at the number box alone: wrapped round the buttons too, a tap on them pressed "less".
  const id = useId();
  return (
    <div>
      <div className="tl-lab">
        <label htmlFor={id}>{label}</label>
        <span className="tl-step">
          <button type="button" className="lk-btn" aria-label={less} onClick={() => onBump(-1)}>−</button>
          <input id={id} inputMode={mode} autoComplete="off" placeholder="0" value={value} onChange={(e) => onType(e.target.value.replace(',', '.').trim())} />
          <button type="button" className="lk-btn" aria-label={more} onClick={() => onBump(1)}>+</button>
        </span>
      </div>
      {error && <p className="tl-err" role="alert">{error}</p>}
    </div>
  );
}
