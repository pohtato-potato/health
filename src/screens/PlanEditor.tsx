import { isGymKind } from '../domain/gym';
import { useState } from 'react';
import { allExercises, CHALLENGE_IDS, CHALLENGE_NAMES, exerciseLibrary, groupExercises, hasGym, isSuperset, placeOfSession, targetText, validatePlan, type ExerciseDef, type Guide, type LoadKind, type Measure, type Place, type PlanDef, type SessionDef } from '../domain/plan';
import { addExercise, addWorkout, moveExercise, removeExercise, removeWorkout, setSuperset, updateExercise } from '../domain/planEdit';
import { patchSettings } from '../db/actions';
import { dayKey } from '../domain/dates';
import { fmtDayMonth } from '../domain/format';
import { uid } from '../db/db';
import { useAllSets, useSessions, useSettings } from '../db/hooks';
import { back, useRoute } from '../router';
import { DecField, IntField, Seg, SwitchRow } from '../ui/controls';
import { BackButton, Field } from '../look/Page';
import { useToast } from '../ui/Toasts';
import { askConfirm } from '../ui/Confirm';
import { nSets, TRAIN_HUE, TrainPage } from './train/shared';

const GUIDE_FIELDS: { key: keyof Guide; label: string; hint: string }[] = [
  { key: 'setup', label: 'Setup', hint: 'Where and how: the bed, the mattress, the wall' },
  { key: 'movement', label: 'The movement', hint: 'What moves, and the path it takes' },
  { key: 'breathing', label: 'Breathing', hint: 'When to breathe in and out' },
  { key: 'faults', label: 'Common faults, one per line', hint: 'Elbows flaring, rushing the lowering' },
  { key: 'feel', label: 'What you should feel', hint: 'Which muscle works' },
  { key: 'stop', label: 'When to stop', hint: 'Pain, not effort' },
  { key: 'progress', label: 'How to progress at home', hint: 'Reps, then a challenge, then load' },
];

/** Edit the training plan in the app: exercises, order, supersets, targets, challenges, cues and guides. */
export function PlanEditor() {
  const settings = useSettings();
  if (!settings?.plan) return <TrainPage title="Plan">{null}</TrainPage>;
  return <Editor initial={settings.plan} />;
}

function Editor({ initial }: { initial: PlanDef }) {
  const toast = useToast();
  const { params } = useRoute();
  // Opened from an exercise's guide: start on that exercise, unfolded.
  const asked = params.get('ex');
  const home = initial.sessions.find((s) => s.exercises.some((e) => e.id === asked));
  const wanted = initial.sessions.find((s) => s.id === params.get('s'));
  const sessions = useSessions();
  const sets = useAllSets();
  const stored = useSettings();
  const library = stored?.exerciseLibrary;
  const versions = stored?.planVersions ?? [];
  const [creating, setCreating] = useState(false);
  const [wName, setWName] = useState('');
  const [wFocus, setWFocus] = useState('');
  const [wPlace, setWPlace] = useState<Place>('home');
  const [plan, setPlan] = useState(initial);
  const [sid, setSid] = useState(home?.id ?? wanted?.id ?? initial.sessions[0].id);
  const [open, setOpen] = useState<string | null>(home ? asked : null);
  const session = plan.sessions.find((s) => s.id === sid)!;
  // By content: saving a version rewrites settings, which hands the same plan back as a new object.
  const dirty = JSON.stringify(plan) !== JSON.stringify(initial);
  const errs = validatePlan(plan);

  const change = (next: SessionDef) => setPlan({ ...plan, sessions: plan.sessions.map((s) => (s.id === sid ? next : s)) });
  const keepVersion = async () => {
    await patchSettings((s) => ({ planVersions: [{ at: Date.now(), plan }, ...(s.planVersions ?? [])] }));
    toast({ text: 'Version saved.' });
  };
  // A version only fills the page: nothing changes until the plan is saved, and it can be taken back.
  const showVersion = (kept: PlanDef) => {
    const was = plan;
    const show = (p: PlanDef) => {
      setPlan(p);
      setSid((id) => (p.sessions.some((s) => s.id === id) ? id : p.sessions[0].id));
      setOpen(null);
    };
    show(kept);
    toast({ text: 'Version shown. Save the plan to use it.', action: { label: 'Undo', run: () => show(was) } });
  };
  const save = async () => {
    if (errs.length) return;
    await patchSettings({ plan });
    toast({ text: 'Plan saved', sub: 'The next session uses it.' });
    back('/train');
  };
  const leave = async () => {
    if (dirty && !(await askConfirm({ title: 'Leave without saving?', body: 'Your changes to the plan will be lost.', yes: 'Leave', danger: true }))) return;
    back('/train');
  };

  // The newest weight lifted for each exercise, else where the plan starts it.
  const loadOf = (ex: ExerciseDef) => [...(sets ?? [])].filter((x) => x.exerciseId === ex.id && x.loadKg !== null && !x.drop).sort((x, y) => y.at - x.at)[0]?.loadKg ?? ex.startKg ?? 0;
  const heaviest = Math.max(1, ...session.exercises.map(loadOf));
  const have = new Set(session.exercises.map((e) => e.id));
  const pool = [...allExercises(plan), ...(library ?? []), ...exerciseLibrary()].filter((e, i, all) => !have.has(e.id) && all.findIndex((x) => x.id === e.id) === i);
  const addNew = () => {
    const id = `ex-${uid().slice(0, 6)}`;
    change(addExercise(session, { id, order: '?', name: 'New exercise', sets: 3, reps: [10, 15], load: 'pair', startKg: 5, measure: 'reps', restSec: 90 }));
    setOpen(id);
  };
  const total = session.exercises.reduce((n, e) => n + e.sets, 0);

  return (
    <TrainPage>
      <header className="lk-hd lk-stick">
        <BackButton onClick={() => void leave()} />
        <div className="lk-hd-name">
          <h1>Plan</h1>
          <small>{plan.name}</small>
        </div>
      </header>
      <div className="tl-tabs" role="tablist" aria-label="Workouts">
        {plan.sessions.map((s) => (
          <button key={s.id} type="button" role="tab" className="lk-btn" aria-selected={s.id === sid} aria-pressed={s.id === sid} onClick={() => (setSid(s.id), setOpen(null))}>
            {s.id.length <= 3 ? s.id : s.name}
          </button>
        ))}
      </div>
      <div className="lk-pad">
        <h2>{session.name}</h2>
        <small>
          {session.focus ? `${session.focus}. ` : ''}
          {hasGym(plan) ? `${placeOfSession(plan, sid) === 'gym' ? 'Gym' : 'Home'}. ` : ''}
          {session.exercises.length} {session.exercises.length === 1 ? 'exercise' : 'exercises'}, {nSets(total)}
        </small>
      </div>
      {session.exercises.length > 0 && (
        <div className="tl-plates" aria-hidden="true">
          {session.exercises.map((ex) => <i key={ex.id} style={{ width: `${34 + (loadOf(ex) / heaviest) * 66}%` }} />)}
          <small>A wider plate is a heavier lift.</small>
        </div>
      )}

      <Field name="Exercises" hue={TRAIN_HUE}>
        <div className="tl-col">
          {groupExercises(session.exercises).map((g) => (
            <div key={g[0].id} className={g.length > 1 ? 'tl-group pair' : 'tl-group'}>
              {g.length > 1 && <small>Superset</small>}
              {g.map((ex) => (
                <ExerciseRow
                  key={ex.id}
                  ex={ex}
                  open={open === ex.id}
                  onToggle={() => setOpen(open === ex.id ? null : ex.id)}
                  onMove={(by) => change(moveExercise(session, ex.id, by))}
                  onChange={(patch) => change(updateExercise(session, ex.id, patch))}
                  onPair={(on) => change(setSuperset(session, ex.id, on))}
                  onRemove={async () => {
                    if (await askConfirm({ title: `Remove ${ex.name}?`, body: 'Logged sets stay in your history.', yes: 'Remove', danger: true })) {
                      change(removeExercise(session, ex.id));
                      setOpen(null);
                    }
                  }}
                  isFirst={session.exercises[0].id === ex.id}
                  isLast={session.exercises[session.exercises.length - 1].id === ex.id}
                />
              ))}
            </div>
          ))}
          <label className="tl-field">
            <span>Add an exercise</span>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value === 'new') return addNew();
                const hit = pool.find((x) => x.id === e.target.value);
                if (hit) change(addExercise(session, hit));
              }}
            >
              <option value="">Choose one</option>
              <option value="new">A new exercise</option>
              {pool.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>

          {creating ? (
            <div className="tl-card tl-flush">
              <label className="tl-field">
                <span>Workout name</span>
                <input value={wName} onChange={(e) => setWName(e.target.value)} placeholder="Pull day" spellCheck autoCapitalize="sentences" aria-label="Workout name" />
              </label>
              <div>
                <b>Where</b>
                <Seg options={[{ id: 'home' as Place, label: 'Home' }, { id: 'gym' as Place, label: 'Gym' }]} value={wPlace} onChange={setWPlace} />
              </div>
              <label className="tl-field">
                <span>Focus (optional)</span>
                <input value={wFocus} onChange={(e) => setWFocus(e.target.value)} placeholder="Back and biceps" spellCheck aria-label="Workout focus" />
              </label>
              <button
                type="button"
                className="lk-btn main"
                disabled={!wName.trim()}
                onClick={() => {
                  const made = addWorkout(plan, { name: wName, place: wPlace, focus: wFocus }, (sessions ?? []).map((x) => x.session));
                  setPlan(made.plan);
                  setSid(made.id);
                  setOpen(null);
                  setCreating(false);
                  setWName('');
                  setWFocus('');
                }}
              >
                Add the workout
              </button>
              <button type="button" className="lk-btn" onClick={() => setCreating(false)}>Cancel</button>
            </div>
          ) : (
            <button type="button" className="lk-btn" onClick={() => setCreating(true)}>New workout</button>
          )}
          {plan.sessions.length > 1 && (
            <button
              type="button"
              className="tl-quiet"
              onClick={async () => {
                if (await askConfirm({ title: `Remove ${session.name}?`, body: 'It leaves the rotation. Sessions you already logged stay in your history.', yes: 'Remove', danger: true })) {
                  const next = removeWorkout(plan, sid);
                  setPlan(next);
                  setSid(next.sessions[0].id);
                  setOpen(null);
                }
              }}
            >
              Remove this workout
            </button>
          )}
        </div>
      </Field>

      <Field name="Saved versions" hue={TRAIN_HUE}>
        <div className="tl-col">
          {versions.map((v, i) => (
            <div className="lk-ln" key={v.at}>
              <span>Version {versions.length - i}, {fmtDayMonth(dayKey(new Date(v.at)))}</span>
              <button type="button" className="lk-btn" aria-label={`Use version ${versions.length - i}`} onClick={() => showVersion(v.plan)}>Use this</button>
            </div>
          ))}
          {!versions.length && <p>None yet. Keep a copy before you change much.</p>}
          <button type="button" className="lk-btn" disabled={errs.length > 0} onClick={() => void keepVersion()}>Save this as a version</button>
        </div>
      </Field>

      {(dirty || errs.length > 0) && (
        <div className="lk-foot">
          {errs.length > 0 && <p className="tl-err" role="alert">{errs[0]}</p>}
          <button type="button" className="lk-btn main" disabled={!dirty || errs.length > 0} onClick={save}>Save the plan</button>
        </div>
      )}
    </TrainPage>
  );
}

function ExerciseRow({
  ex,
  open,
  onToggle,
  onMove,
  onChange,
  onPair,
  onRemove,
  isFirst,
  isLast,
}: {
  ex: ExerciseDef;
  open: boolean;
  onToggle: () => void;
  onMove: (by: -1 | 1) => void;
  onChange: (patch: Partial<ExerciseDef>) => void;
  onPair: (on: boolean) => void;
  onRemove: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const measure: Measure = ex.measure ?? (ex.seconds ? 'seconds' : 'reps');
  const range = measure === 'seconds' ? ex.seconds : measure === 'steps' ? ex.steps : ex.reps;
  const key = measure === 'seconds' ? 'seconds' : measure === 'steps' ? 'steps' : 'reps';
  const setRange = (lo: number | undefined, hi: number | undefined) => onChange({ [key]: [lo ?? range?.[0] ?? 1, hi ?? range?.[1] ?? 1] } as Partial<ExerciseDef>);
  const guide: Guide = ex.guide ?? { setup: '', movement: '', breathing: '', faults: [], feel: '', stop: '', progress: '' };

  return (
    <div className="tl-ex">
      <button type="button" className="lk-ln" aria-expanded={open} onClick={onToggle}>
        <span>
          {ex.name}
          <small>{measure === 'steps' && ex.steps ? `${ex.sets} × ${ex.steps[0]}–${ex.steps[1]} steps` : targetText(ex)}</small>
        </span>
        <small>{open ? 'Less' : 'More'}</small>
      </button>
      <div className="tl-exacts">
        <button type="button" className="lk-btn" aria-label={`One set fewer of ${ex.name}`} disabled={ex.sets <= 1} onClick={() => onChange({ sets: ex.sets - 1 })}>−</button>
        <b>{nSets(ex.sets)}</b>
        <button type="button" className="lk-btn" aria-label={`One set more of ${ex.name}`} onClick={() => onChange({ sets: ex.sets + 1 })}>+</button>
        <button type="button" className="lk-btn" aria-label={`Move ${ex.name} up`} disabled={isFirst} onClick={() => onMove(-1)}>Up</button>
        <button type="button" className="lk-btn" aria-label={`Move ${ex.name} down`} disabled={isLast} onClick={() => onMove(1)}>Down</button>
      </div>
      {open && (
        <div className="tl-col tl-exform">
          <label className="tl-field">
            <span>Name</span>
            <input value={ex.name} onChange={(e) => onChange({ name: e.target.value })} spellCheck autoCapitalize="sentences" />
          </label>
          <div className="tl-field">
            <span>Counts</span>
            <Seg
              options={[
                { id: 'reps', label: 'Reps' },
                { id: 'seconds', label: 'Seconds' },
                { id: 'steps', label: 'Steps' },
              ]}
              value={measure}
              onChange={(m) => onChange({ measure: m, ...(m === 'seconds' ? { seconds: ex.seconds ?? [30, 45] } : m === 'steps' ? { steps: ex.steps ?? [60, 90] } : { reps: ex.reps ?? [10, 15] }) })}
            />
          </div>
          <div className="tl-three">
            <label className="tl-field">
              <span>Sets</span>
              <IntField value={ex.sets} onChange={(v) => onChange({ sets: Math.max(1, v ?? 1) })} />
            </label>
            <label className="tl-field">
              <span>From</span>
              <IntField value={range?.[0]} onChange={(v) => setRange(v, undefined)} />
            </label>
            <label className="tl-field">
              <span>To</span>
              <IntField value={range?.[1]} onChange={(v) => setRange(undefined, v)} />
            </label>
          </div>
          <div className="tl-field">
            <span>Load</span>
            {isGymKind(ex.load) ? (
              <p>
                Gym kit: {ex.load === 'barbell' ? 'barbell, total kg' : ex.load === 'stack' ? 'machine stack' : ex.load === 'plates' ? 'plates added' : 'assist (less is progress)'}. Set in the plan file.
              </p>
            ) : (
            <Seg<LoadKind>
              options={[
                { id: 'pair', label: 'Two dumbbells' },
                { id: 'single', label: 'One' },
                { id: 'body', label: 'Body' },
                { id: 'band', label: 'Band' },
              ]}
              value={ex.load}
              onChange={(load) => onChange({ load })}
            />
            )}
          </div>
          <div className="lk-pair">
            {(ex.load === 'pair' || ex.load === 'single') && (
              <label className="tl-field">
                <span>Start, kg</span>
                <DecField value={ex.startKg} onChange={(startKg) => onChange({ startKg })} />
              </label>
            )}
            <label className="tl-field">
              <span>Rest, seconds</span>
              <IntField value={ex.restSec} onChange={(restSec) => onChange({ restSec })} placeholder="90" />
            </label>
            {(ex.load === 'pair' || ex.load === 'single') && (
              <label className="tl-field">
                <span>Drop set to, kg</span>
                <DecField value={ex.drop?.kg} onChange={(kg) => onChange({ drop: kg ? { kg } : undefined })} placeholder="None" />
              </label>
            )}
          </div>
          <div className="list">
            <SwitchRow title="Each side" checked={!!ex.perSide} onChange={(perSide) => onChange({ perSide, ...(perSide ? {} : { lead: undefined }) })} />
            <SwitchRow title={isSuperset(ex) ? 'In a superset' : 'Superset with the next one'} sub={isLast && !isSuperset(ex) ? 'Add another exercise after it first' : undefined} checked={isSuperset(ex)} onChange={(on) => !(isLast && on) && onPair(on)} />
            <SwitchRow title="Tired hands afterwards" sub="Grip-heavy: inputs switch to big dials and chips" checked={!!ex.tiredHands} onChange={(tiredHands) => onChange({ tiredHands })} />
          </div>
          {ex.perSide && (
            <div className="tl-field">
              <span>Lead side</span>
              <Seg
                options={[
                  { id: 'none', label: 'Either' },
                  { id: 'L', label: 'Left' },
                  { id: 'R', label: 'Right' },
                ]}
                value={ex.lead ?? 'none'}
                onChange={(v) => onChange({ lead: v === 'none' ? undefined : v })}
              />
            </div>
          )}
          <div className="tl-field">
            <span>Challenges</span>
            <div className="lk-acts">
              {CHALLENGE_IDS.map((c) => {
                const on = !!ex.challenges?.includes(c);
                return (
                  <button key={c} type="button" className="lk-btn" aria-pressed={on} onClick={() => onChange({ challenges: on ? ex.challenges!.filter((x) => x !== c) : [...(ex.challenges ?? []), c] })}>
                    {CHALLENGE_NAMES[c]}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="tl-field">
            <span>Your cue</span>
            <input value={ex.cue ?? ''} onChange={(e) => onChange({ cue: e.target.value || undefined })} placeholder="Elbows tucked, lower for three" spellCheck />
          </label>
          <details className="tl-more">
            <summary>Guide</summary>
            <div className="tl-col">
              {GUIDE_FIELDS.map((f) => (
                <label key={f.key} className="tl-field">
                  <span>{f.label}</span>
                  <textarea
                    
                    rows={f.key === 'faults' ? 4 : 3}
                    placeholder={f.hint}
                    value={f.key === 'faults' ? guide.faults.join('\n') : guide[f.key]}
                    onChange={(e) => onChange({ guide: { ...guide, [f.key]: f.key === 'faults' ? e.target.value.split('\n') : e.target.value } })}
                    spellCheck
                  />
                </label>
              ))}
            </div>
          </details>
          <button type="button" className="tl-quiet" onClick={onRemove}>
            Remove this exercise
          </button>
        </div>
      )}
    </div>
  );
}
