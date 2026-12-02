import { useState } from 'react';
import { saveImportedWorkout } from '../db/pastWorkout';
import { patchSettings } from '../db/actions';
import { db } from '../db/db';
import { useSettings, useToday } from '../db/hooks';
import { emptyCardio, type CardioDraft } from '../domain/cardio';
import { addDays } from '../domain/dates';
import { fmtDayMonth } from '../domain/format';
import { unitFor, unitLabel } from '../domain/gym';
import { allExercises, exerciseLibrary, findSession, measureOf, placeOfSession, targetText, type ExerciseDef, type PlanDef } from '../domain/plan';
import { blankRows, pastDateOk, pastWorkoutOf, PAST_DAYS, type PastRow } from '../domain/pastWorkout';
import { makeExercise, type NewExercise } from '../domain/planEdit';
import type { Settings } from '../domain/types';
import { closeSheet } from '../router';
import { askConfirm } from '../ui/Confirm';
import { DecField, IntField, TimeTile } from '../ui/controls';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toasts';
import { CardioFields } from './CardioFields';
import { NewExerciseForm } from './NewExerciseForm';

const valueWord = (ex: ExerciseDef) => (measureOf(ex) === 'seconds' ? 'Seconds' : measureOf(ex) === 'steps' ? 'Steps' : 'Reps');
const touched = (rows: PastRow[]) => rows.some((r) => r.sets.some((s) => s.value !== undefined || s.kg !== undefined));

/**
 * Train, "Log a past workout": a date up to 14 days back, which workout, then the set list (no timers, times
 * optional). Saves one done session on that date; late credit (Football) is told afterwards.
 */
export function PastWorkoutSheet() {
  const settings = useSettings();
  const today = useToday();
  if (!settings?.plan) return <Sheet title="Log a past workout">{null}</Sheet>;
  return <PastForm settings={settings} plan={settings.plan} today={today} />;
}

function PastForm({ settings, plan, today }: { settings: Settings; plan: PlanDef; today: string }) {
  const toast = useToast();
  const oldest = addDays(today, -PAST_DAYS);
  const [date, setDate] = useState(addDays(today, -1));
  const first = plan.sessions[0];
  const [sid, setSid] = useState(first.id);
  const [rows, setRows] = useState<PastRow[]>(() => blankRows(first.exercises));
  const [start, setStart] = useState<number | undefined>();
  const [length, setLength] = useState<number | undefined>();
  const [cardio, setCardio] = useState<CardioDraft[]>([]);
  const [picking, setPicking] = useState(false);
  const [making, setMaking] = useState(false);
  const [saving, setSaving] = useState(false);
  const def = findSession(plan, sid)!;
  const place = placeOfSession(plan, sid);

  const pickWorkout = async (id: string) => {
    if (id === sid) return;
    if (touched(rows) && !(await askConfirm({ title: 'Change the workout?', body: 'The sets you typed for this one will be cleared.', yes: 'Change it' }))) return;
    setSid(id);
    setRows(blankRows(findSession(plan, id)!.exercises));
  };
  const setCell = (ri: number, si: number, patch: { kg?: number | undefined; value?: number | undefined }) =>
    setRows(rows.map((r, i) => (i === ri ? { ...r, sets: r.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) } : r)));
  const addRow = (ex: ExerciseDef) => {
    setRows([...rows, ...blankRows([ex])]);
    setPicking(false);
    setMaking(false);
  };
  const makeNew = async (input: NewExercise) => {
    const used = (await db.sets.orderBy('exerciseId').uniqueKeys()) as string[];
    const ex = makeExercise(input, [...allExercises(plan).map((e) => e.id), ...exerciseLibrary().map((e) => e.id), ...used]);
    await patchSettings((s) => ({ exerciseLibrary: [...(s.exerciseLibrary ?? []), ex] }));
    addRow(ex);
  };

  const form = { date, sessionId: sid, planName: plan.name, planVersion: plan.planVersion, place, startMinutes: start, durationMin: length, rows, cardio };
  const work = pastWorkoutOf(form, (ex) => unitFor(ex, settings));
  const ok = pastDateOk(date, today) && !!work;
  const save = async () => {
    if (!work || saving) return;
    setSaving(true);
    try {
      await saveImportedWorkout(work);
      toast({ text: `${def.name} saved`, sub: `On ${fmtDayMonth(date)}.` });
      closeSheet();
    } finally {
      setSaving(false);
    }
  };
  const inRows = new Set(rows.map((r) => r.ex.id));
  const more = [...allExercises(plan), ...exerciseLibrary()].filter((e, i, all) => !inRows.has(e.id) && all.findIndex((x) => x.id === e.id) === i);

  return (
    <Sheet title="Log a past workout" sub={`Up to ${PAST_DAYS} days back`} tall>
      <label className="flabel">
        <span className="lbl">Day</span>
        <input className="field" type="date" min={oldest} max={today} value={date} aria-label="Day of the workout" onChange={(e) => e.target.value && setDate(e.target.value)} />
        {!pastDateOk(date, today) && <span className="t13 apri">Pick a day from {fmtDayMonth(oldest)} to today.</span>}
      </label>

      <div className="flabel">
        <span className="lbl">Which workout</span>
        <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-start' }} role="radiogroup" aria-label="Which workout">
          {plan.sessions.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={sid === s.id} className={`chip sm${sid === s.id ? ' on' : ''}`} onClick={() => void pickWorkout(s.id)}>
              {s.id.length <= 3 ? `${s.id} · ${s.name}` : s.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid2">
        <TimeTile label="Started (optional)" minutes={start} onChange={setStart} />
        <label className="flabel">
          <span className="lbl">Minutes (optional)</span>
          <IntField value={length} onChange={setLength} placeholder="45" label="How long it took, in minutes" />
        </label>
      </div>

      {rows.map((r, ri) => {
        const loaded = r.ex.load !== 'body' && r.ex.load !== 'band';
        const unit = unitLabel(r.ex.load, unitFor(r.ex, settings));
        return (
          <div key={r.ex.id} className="col gap8">
            <div className="col gap2">
              <span className="t15">{r.ex.name}</span>
              <span className="t13 q">{targetText(r.ex)}</span>
            </div>
            {r.sets.map((s, si) => (
              <div key={si} className="row" style={{ gap: 8, alignItems: 'center' }}>
                <span className="t14 q tn" style={{ width: 44, flex: 'none' }}>Set {si + 1}</span>
                {loaded && <DecField value={s.kg} onChange={(kg) => setCell(ri, si, { kg })} placeholder={unit} label={`${r.ex.name} set ${si + 1} load, ${unit}`} />}
                <IntField value={s.value} onChange={(value) => setCell(ri, si, { value })} placeholder={valueWord(r.ex)} label={`${r.ex.name} set ${si + 1} ${valueWord(r.ex).toLowerCase()}`} />
              </div>
            ))}
            <div className="row" style={{ gap: 16, justifyContent: 'flex-start' }}>
              <button type="button" className="link" style={{ minHeight: 44 }} onClick={() => setRows(rows.map((x, i) => (i === ri ? { ...x, sets: [...x.sets, {}] } : x)))}>
                + Add a set
              </button>
              <button type="button" className="link" style={{ minHeight: 44, color: 'var(--rose)' }} onClick={() => setRows(rows.filter((_, i) => i !== ri))}>
                Leave it out
              </button>
            </div>
          </div>
        );
      })}

      {picking ? (
        making ? (
          <NewExerciseForm onMake={(e) => void makeNew(e)} label="Make it and add it" />
        ) : (
          <div className="col gap8">
            <div className="list">
              {more.map((e) => (
                <button key={e.id} type="button" className="li" onClick={() => addRow(e)}>
                  <span className="s">
                    <span>{e.name}</span>
                    <small>{targetText(e)}</small>
                  </span>
                </button>
              ))}
            </div>
            <button type="button" className="btn ghost block" onClick={() => setMaking(true)}>
              Make a new exercise
            </button>
          </div>
        )
      ) : (
        <button type="button" className="btn ghost block" onClick={() => setPicking(true)}>
          + Add an exercise
        </button>
      )}

      {cardio.map((c, i) => (
        <div key={i} className="col gap8">
          <CardioFields value={c} onChange={(d) => setCardio(cardio.map((x, j) => (j === i ? d : x)))} />
          <button type="button" className="link" style={{ minHeight: 44, alignSelf: 'flex-start', color: 'var(--rose)' }} onClick={() => setCardio(cardio.filter((_, j) => j !== i))}>
            Remove this cardio
          </button>
        </div>
      ))}
      <button type="button" className="btn ghost block" onClick={() => setCardio([...cardio, emptyCardio()])}>
        + Cardio
      </button>

      <button type="button" className="btn lg block" disabled={!ok || saving} onClick={() => void save()}>
        Save workout
      </button>
      {!work && <span className="t13 q lh">Fill in at least one set or some cardio to save.</span>}
    </Sheet>
  );
}
