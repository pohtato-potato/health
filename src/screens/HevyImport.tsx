import { useEffect, useMemo, useRef, useState } from 'react';
import { useAllSets, useSettings } from '../db/hooks';
import { allExercises, findExercise, type ExerciseDef, type LoadKind, type Measure, type PlanDef } from '../domain/plan';
import { FAMILY_CHOICES } from '../domain/exerciseLibrary';
import { fmtDayMonth } from '../domain/format';
import { dayKey } from '../domain/dates';
import { CARDIO_ID, guessLoadKind, guessSession, hevyNamesOf, idFromName, matchHevyName, gymSessions, type NameMatch } from '../domain/hevy/match';
import { checkTotals, mergeHevyWorkouts, parseHevyText, type HevyCardio, type HevyWorkout } from '../domain/hevy/parse';
import { findDuplicate, OTHER_GYM_SESSION, saveHevyWorkout } from '../domain/hevy/save';
import { closeReader, readScreenshot } from '../ocr/reader';
import { go } from '../router';
import { askConfirm } from '../ui/Confirm';
import { DecField, IntField } from '../ui/controls';
import { TrainPage } from './train/shared';
import { useToast } from '../ui/Toasts';
import type { SetEntry, TrainingSession } from '../domain/types';

const NEW = '__new';

interface DraftSet {
  key: number;
  setNo: number;
  kg: number | undefined;
  /** Reps, or seconds when the exercise is a hold. */
  n: number | undefined;
  unsure?: string;
}

interface DraftEx {
  hevyName: string;
  /** An exercise id, or NEW. */
  pick: string;
  closeMatch: boolean;
  newName: string;
  load: LoadKind;
  measure: Measure;
  family: string;
  sets: DraftSet[];
}

interface Draft {
  date: string;
  time: string;
  minutes: number | undefined;
  /** A plan session id, OTHER_GYM_SESSION, or null to follow the guess. */
  session: string | null;
  exercises: DraftEx[];
  cardio: HevyCardio[];
}

let keySeq = 0;

function toDraft(w: HevyWorkout, ctx: { names: Record<string, string>; plan?: PlanDef; used: { id: string; name: string }[]; library: ExerciseDef[] }): Draft {
  const exercises = w.exercises.map((e): DraftEx => {
    const m: NameMatch = matchHevyName(e.name, ctx);
    const seconds = e.sets.some((s) => s.seconds !== undefined);
    const hasLoad = e.sets.some((s) => !!s.loadKg);
    const known = m.kind === 'exercise' ? findExercise(ctx.plan ?? ({ sessions: [] } as unknown as PlanDef), m.id, ctx.library) : undefined;
    return {
      hevyName: e.name,
      pick: m.kind === 'exercise' ? m.id : NEW,
      closeMatch: m.kind === 'exercise' && m.unsure,
      newName: e.name,
      load: known?.load ?? guessLoadKind(e.name, hasLoad),
      measure: known?.measure ?? (seconds ? 'seconds' : 'reps'),
      family: '',
      sets: e.sets.map((s) => ({ key: ++keySeq, setNo: s.setNo, kg: s.loadKg ?? undefined, n: s.seconds ?? s.reps, unsure: s.unsure })),
    };
  });
  return {
    date: w.date ?? '',
    time: w.startTime ?? '',
    minutes: w.minutes,
    session: null,
    exercises,
    cardio: w.cardio.map((c) => ({ ...c })),
  };
}

/** The draft back as a parsed workout, for the totals check. */
function asWorkout(d: Draft, totals: HevyWorkout['totals']): HevyWorkout {
  return {
    kind: 'workout',
    date: d.date,
    startTime: d.time,
    totals,
    exercises: d.exercises.map((e) => ({
      name: e.hevyName,
      sets: e.sets.map((s) => ({ setNo: s.setNo, loadKg: s.kg ?? null, ...(e.measure === 'seconds' ? { seconds: s.n } : { reps: s.n }) })),
    })),
    cardio: d.cardio,
    warnings: [],
  };
}

const fmt = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 2 });

/** Add from Hevy: pick screenshots, read them on the phone, check, then save. Nothing is saved before the check screen. */
export function HevyImport() {
  const settings = useSettings();
  const allSets = useAllSets();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [texts, setTexts] = useState<string[]>([]);
  const [reading, setReading] = useState<{ n: number; of: number; status: string; progress: number } | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [totals, setTotals] = useState<HevyWorkout['totals']>({});
  const [parsed, setParsed] = useState<HevyWorkout | null>(null);
  const [dirty, setDirty] = useState(false);
  const [dup, setDup] = useState<TrainingSession | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => () => void closeReader(), []);

  const plan = settings?.plan;
  const names = useMemo(() => hevyNamesOf(settings), [settings]);
  const library = useMemo(() => settings?.exerciseLibrary ?? [], [settings]);
  const used = useMemo(() => usedBefore(allSets ?? [], plan), [allSets, plan]);

  useEffect(() => {
    let live = true;
    if (draft?.date && draft.time) void findDuplicate(draft.date, draft.time).then((s) => live && setDup(s));
    else setDup(undefined);
    return () => void (live = false);
  }, [draft?.date, draft?.time]);

  const options = useMemo(() => {
    const list: { id: string; label: string; group: string }[] = [];
    const seen = new Set<string>();
    const add = (id: string, label: string, group: string) => {
      if (seen.has(id) || id === CARDIO_ID) return;
      seen.add(id);
      list.push({ id, label, group });
    };
    if (plan) for (const e of allExercises(plan)) add(e.id, e.name, 'In your plan');
    for (const l of library) add(l.id, l.name, 'In your library');
    for (const u of used) add(u.id, u.name, 'Used before');
    for (const [k, id] of Object.entries(names)) add(id, k, 'Known from Hevy');
    return list;
  }, [plan, library, used, names]);

  if (!settings || !allSets) return <TrainPage title="From Hevy">{null}</TrainPage>;

  const load = (all: string[]) => {
    const w = mergeHevyWorkouts(all.map(parseHevyText));
    if (!w.exercises.length && !w.cardio.length) {
      setError('No exercises were found. Is it the workout page in Hevy, with the sets showing?');
      return false;
    }
    setParsed(w);
    setTotals(w.totals);
    setDraft(toDraft(w, { names, plan, used, library }));
    setDirty(false);
    setError('');
    return true;
  };

  const pickFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    if (draft && dirty && !(await askConfirm({ title: 'Read again?', body: 'Adding screenshots reads the workout again. Your changes so far are replaced.', yes: 'Read again' }))) return;
    setError('');
    const next = [...texts];
    try {
      for (let i = 0; i < files.length; i++) {
        setReading({ n: i + 1, of: files.length, status: 'Starting', progress: 0 });
        next.push(await readScreenshot(files[i], (p) => setReading({ n: i + 1, of: files.length, status: p.status, progress: p.progress })));
      }
      setTexts(next);
      load(next);
    } catch (e) {
      console.error('hevy reader', e);
      setError('Reading failed. The reader files may not have loaded. Try again; the first read needs a moment.');
    } finally {
      setReading(null);
    }
  };

  const edit = (f: (d: Draft) => Draft) => {
    setDraft((d) => (d ? f(d) : d));
    setDirty(true);
  };
  const editEx = (i: number, f: (e: DraftEx) => DraftEx) => edit((d) => ({ ...d, exercises: d.exercises.map((e, j) => (j === i ? f(e) : e)) }));

  // Which plan session it was: the best overlap, unless the owner picked.
  const mappedIds = draft ? draft.exercises.filter((e) => e.pick !== NEW).map((e) => e.pick) : [];
  const guess = plan && draft ? guessSession(plan, mappedIds) : null;
  const sessionId = draft ? draft.session ?? guess?.session?.id ?? OTHER_GYM_SESSION : OTHER_GYM_SESSION;

  const check = draft ? checkTotals(asWorkout(draft, totals)) : null;
  const sets = draft ? draft.exercises.reduce((n, e) => n + e.sets.length, 0) : 0;
  const newBad = draft?.exercises.some((e) => e.pick === NEW && e.sets.length > 0 && !e.newName.trim());
  const ready = !!draft && !!draft.date && !!draft.time && !!draft.minutes && sets + draft.cardio.length > 0 && !newBad && !saving;

  const save = async () => {
    if (!draft || !plan || !ready) return;
    if (dup && !(await askConfirm({ title: 'Save it again?', body: `A workout on ${fmtDayMonth(draft.date)} at ${draft.time} is already saved. Saving again makes a second one.`, yes: 'Save again' }))) return;
    setSaving(true);
    try {
      const remember: Record<string, string> = {};
      const exercises = draft.exercises
        .filter((e) => e.sets.length > 0)
        .map((e) => {
          const id = e.pick === NEW ? idFromName(e.newName) : e.pick;
          remember[e.hevyName] = id;
          const known = findExercise(plan, id, library);
          return {
            exerciseId: id,
            name: e.pick === NEW ? e.newName.trim() : known?.name ?? options.find((o) => o.id === id)?.label ?? e.hevyName,
            load: known?.load ?? e.load,
            ...(e.pick === NEW ? { isNew: true, measure: e.measure, ...(e.family ? { family: e.family } : {}) } : {}),
            sets: e.sets.map((s, i) => ({
              setNo: i + 1,
              loadKg: s.kg ?? null,
              ...(e.measure === 'seconds' ? { seconds: s.n ?? 0 } : { reps: s.n ?? 0 }),
            })),
          };
        });
      const s = await saveHevyWorkout({
        date: draft.date,
        startTime: draft.time,
        minutes: draft.minutes!,
        session: sessionId,
        planName: plan.name,
        planVersion: plan.planVersion,
        exercises,
        cardio: draft.cardio,
        remember,
      });
      go('/session/done', { id: s.id }, { replace: true });
    } catch (e) {
      console.error('hevy save', e);
      toast({ text: 'Could not save that workout' });
      setSaving(false);
    }
  };

  const pick = () => fileRef.current?.click();
  return (
    <TrainPage title="From Hevy">
      <div className="tl-log-page tl-hevy">
        {!draft && (
          <div className="tl-last tl-col">
            <h2>Read a workout screenshot</h2>
            <p>Pick one or more screenshots of a Hevy workout. Reading happens on this phone and nothing is sent anywhere. You check everything before it is saved.</p>
            <small>The first time it loads the reader, about 12 MB, then it works offline.</small>
          </div>
        )}
        {reading && (
          <div className="tl-last tl-col">
            <h3 role="status">Reading screenshot {reading.n} of {reading.of}</h3>
            <small>{reading.status} {reading.progress > 0 ? `${Math.round(reading.progress * 100)}%` : ''}</small>
            <div className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.round(reading.progress * 100)}%` }} /></div>
          </div>
        )}
        {error && <p className="tl-err" role="alert">{error}</p>}
        {!draft && !reading && <button type="button" className="lk-btn main" onClick={pick}>Pick screenshots</button>}
        {!draft && !plan && <button type="button" className="lk-btn" onClick={() => go('/plan')}>Add a plan first</button>}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => (void pickFiles(e.target.files), (e.target.value = ''))} />

        {draft && parsed && check && plan && (
          <>
            <div className={`tl-last tl-col${check.ok ? '' : ' warn'}`}>
              <h3>{parsed.kind === 'routine' ? `Routine${parsed.title ? `: ${parsed.title}` : ''}` : check.ok ? '✓ Matches Hevy’s totals' : 'Does not match Hevy’s totals'}</h3>
              <p>
                Read: {check.sets.read} sets, {fmt(check.volume.read)} kg.
                {check.sets.hevy !== undefined || check.volume.hevy !== undefined ? ` Hevy: ${check.sets.hevy ?? '?'} sets, ${check.volume.hevy !== undefined ? fmt(check.volume.hevy) : '?'} kg.` : ' This page has no totals to check against.'}
              </p>
              {check.problems.map((p) => <p key={p} className="tl-err">{p}</p>)}
              {parsed.kind === 'routine' && <p>A routine has no date or time. Fill them in below.</p>}
            </div>
            {dup && (
              <div className="tl-last tl-col warn">
                <h3>Already saved?</h3>
                <p>A workout on {fmtDayMonth(dup.date)} at {draft.time} is already in Health. Saving this makes a second one.</p>
              </div>
            )}

            <h3>When, at the gym</h3>
            <label className="tl-field"><span>Date</span><input type="date" value={draft.date} max={dayKey()} onChange={(e) => edit((d) => ({ ...d, date: e.target.value }))} /></label>
            <label className="tl-field"><span>Start time</span><input type="time" value={draft.time} onChange={(e) => edit((d) => ({ ...d, time: e.target.value }))} /></label>
            <label className="tl-field"><span>Length, minutes</span><IntField label="Length in minutes" value={draft.minutes} onChange={(v) => edit((d) => ({ ...d, minutes: v }))} /></label>
            {(!draft.date || !draft.time || !draft.minutes) && <p className="tl-err">Fill in the date, start time and length.</p>}

            <label className="tl-field">
              <span>{guess?.session ? `Which workout. Best match: ${guess.session.name} (${Math.round(guess.overlap * 100)}% of the exercises)` : 'Which workout. No session matches well'}</span>
              <select aria-label="Which workout" value={sessionId} onChange={(e) => edit((d) => ({ ...d, session: e.target.value }))}>
                {gymSessions(plan).map((s) => <option key={s.id} value={s.id}>{s.id.length <= 3 ? `${s.id} · ${s.name}` : s.name}</option>)}
                <option value={OTHER_GYM_SESSION}>Other gym workout</option>
              </select>
            </label>

            {draft.exercises.map((e, i) => (
              <section className="tl-hx" key={`${e.hevyName}-${i}`}>
                <h3>{e.hevyName}</h3>
                <label className="tl-field">
                  <span>Counts as{e.closeMatch ? ' (closest match, please check)' : ''}</span>
                  <select aria-label={`${e.hevyName} counts as`} value={e.pick} onChange={(ev) => editEx(i, (x) => ({ ...x, pick: ev.target.value, closeMatch: false }))}>
                    {['In your plan', 'In your library', 'Used before', 'Known from Hevy'].map((g) => {
                      const items = options.filter((o) => o.group === g);
                      return items.length ? <optgroup key={g} label={g}>{items.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup> : null;
                    })}
                    <option value={NEW}>New exercise</option>
                  </select>
                </label>
                {e.pick === NEW && (
                  <>
                    <label className="tl-field"><span>Name</span><input value={e.newName} onChange={(ev) => editEx(i, (x) => ({ ...x, newName: ev.target.value }))} /></label>
                    <label className="tl-field">
                      <span>What the number is</span>
                      <select aria-label="Load kind" value={e.load} onChange={(ev) => editEx(i, (x) => ({ ...x, load: ev.target.value as LoadKind }))}>
                        <option value="stack">Machine or cable stack</option>
                        <option value="plates">Plates on a machine</option>
                        <option value="barbell">Barbell, total kg</option>
                        <option value="pair">Dumbbell, kg each</option>
                        <option value="body">Bodyweight</option>
                      </select>
                    </label>
                    <label className="tl-field">
                      <span>Counts</span>
                      <select aria-label="Measure" value={e.measure} onChange={(ev) => editEx(i, (x) => ({ ...x, measure: ev.target.value as Measure }))}>
                        <option value="reps">Reps</option>
                        <option value="seconds">Seconds held</option>
                      </select>
                    </label>
                    <label className="tl-field">
                      <span>Trains (optional)</span>
                      <select aria-label="What it trains" value={e.family} onChange={(ev) => editEx(i, (x) => ({ ...x, family: ev.target.value }))}>
                        <option value="">Not sure</option>
                        {FAMILY_CHOICES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                      </select>
                    </label>
                  </>
                )}
                {e.sets.map((s, j) => (
                  <div key={s.key}>
                    <div className={`tl-hset${s.unsure ? ' unsure' : ''}`}>
                      <b>{j + 1}</b>
                      <DecField label={`Set ${j + 1} kilograms`} placeholder="kg" value={s.kg} onChange={(v) => editEx(i, (x) => ({ ...x, sets: x.sets.map((y) => (y.key === s.key ? { ...y, kg: v, unsure: undefined } : y)) }))} />
                      <IntField label={e.measure === 'seconds' ? `Set ${j + 1} seconds` : `Set ${j + 1} reps`} placeholder={e.measure === 'seconds' ? 'sec' : 'reps'} value={s.n} onChange={(v) => editEx(i, (x) => ({ ...x, sets: x.sets.map((y) => (y.key === s.key ? { ...y, n: v, unsure: undefined } : y)) }))} />
                      <button type="button" className="lk-btn" aria-label={`Remove set ${j + 1}`} onClick={() => editEx(i, (x) => ({ ...x, sets: x.sets.filter((y) => y.key !== s.key) }))}>×</button>
                    </div>
                    {s.unsure && <p className="tl-err">Check this row: {s.unsure}.</p>}
                  </div>
                ))}
                <button type="button" className="lk-btn" onClick={() => editEx(i, (x) => ({ ...x, sets: [...x.sets, { key: ++keySeq, setNo: x.sets.length + 1, kg: x.sets.at(-1)?.kg, n: undefined }] }))}>Add a set</button>
              </section>
            ))}

            {draft.cardio.map((c, i) => (
              <section className="tl-hx" key={`${c.name}-${i}`}>
                <h3>Cardio: {c.name}</h3>
                <label className="tl-field"><span>Kilometres</span><DecField label={`${c.name} kilometres`} value={c.km} onChange={(v) => edit((d) => ({ ...d, cardio: d.cardio.map((x, j) => (j === i ? { ...x, km: v } : x)) }))} /></label>
                <label className="tl-field"><span>Minutes</span><DecField label={`${c.name} minutes`} value={c.minutes} onChange={(v) => edit((d) => ({ ...d, cardio: d.cardio.map((x, j) => (j === i ? { ...x, minutes: v } : x)) }))} /></label>
                <button type="button" className="lk-btn" onClick={() => edit((d) => ({ ...d, cardio: d.cardio.filter((_, j) => j !== i) }))}>Remove this cardio</button>
              </section>
            ))}

            <button type="button" className="lk-btn" onClick={pick}>Add another screenshot</button>
            <div className="lk-foot">
              <button type="button" className="lk-btn main" disabled={!ready} onClick={save}>{saving ? 'Saving…' : `Save the workout${sets ? ` (${sets} sets)` : ''}`}</button>
            </div>
          </>
        )}
      </div>
    </TrainPage>
  );
}

/** Exercises with sets on record that the plan does not have, newest name first. */
function usedBefore(sets: SetEntry[], plan: PlanDef | undefined): { id: string; name: string }[] {
  const inPlan = new Set(plan ? allExercises(plan).map((e) => e.id) : []);
  const byId = new Map<string, string>();
  for (const s of sets) if (!inPlan.has(s.exerciseId)) byId.set(s.exerciseId, s.exercise);
  return [...byId].map(([id, name]) => ({ id, name }));
}
