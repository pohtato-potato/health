import { useEffect, useMemo, useRef, useState } from 'react';
import '../styles/hevy.css';
import { useAllSets, useSettings } from '../db/hooks';
import { allExercises, findExercise, type ExerciseDef, type LoadKind, type Measure, type PlanDef } from '../domain/plan';
import { FAMILY_CHOICES } from '../domain/exerciseLibrary';
import { fmtDayMonth } from '../domain/format';
import { dayKey } from '../domain/dates';
import { CARDIO_ID, guessLoadKind, guessSession, hevyNamesOf, idFromName, matchHevyName, gymSessions, type NameMatch } from '../domain/hevy/match';
import { checkTotals, mergeHevyWorkouts, parseHevyText, type HevyCardio, type HevyWorkout } from '../domain/hevy/parse';
import { findDuplicate, OTHER_GYM_SESSION, saveHevyWorkout } from '../domain/hevy/save';
import { closeReader, readScreenshot } from '../ocr/reader';
import { back, go } from '../router';
import { askConfirm } from '../ui/Confirm';
import { DecField, IntField } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { Action, BackLink, Panel, Sect } from '../ui/kit/Kit';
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

  if (!settings || !allSets) return <div className="page" />;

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
      toast({ text: 'Saved from Hevy', sub: `${sessionId === OTHER_GYM_SESSION ? 'Gym workout' : sessionId} on ${fmtDayMonth(s.date)}` });
      go('/train', undefined, { replace: true });
    } catch (e) {
      console.error('hevy save', e);
      toast({ text: 'Could not save that workout' });
      setSaving(false);
    }
  };

  return (
    <div className="page tr-kit k-light hv" style={{ paddingBottom: 'calc(120px + var(--safe-bottom))' }}>
      <div className="k-page">
        <header className="k-head">
          <BackLink label="Train" onClick={() => back('/train')} />
          <h1 className="k-title">From Hevy</h1>
          <span aria-hidden="true" />
        </header>

        {!draft && (
          <Panel ink="#9db4d6">
            <b className="k-lb">Read a workout screenshot</b>
            <span className="k-q">Pick one or more screenshots of a Hevy workout. Reading happens on this phone and nothing is sent anywhere. You check everything before it is saved.</span>
            <span className="k-q">The first time it loads the reader, about 12 MB, then it works offline.</span>
          </Panel>
        )}

        {reading && (
          <Panel ink="#f2c46d">
            <b className="k-lb" role="status">
              Reading screenshot {reading.n} of {reading.of}
            </b>
            <span className="k-q">
              {reading.status} {reading.progress > 0 ? `${Math.round(reading.progress * 100)}%` : ''}
            </span>
            <div className="hv-bar" aria-hidden="true">
              <i style={{ width: `${Math.round(reading.progress * 100)}%` }} />
            </div>
          </Panel>
        )}

        {error && (
          <Panel ink="#ff9a76">
            <b className="k-lb" role="alert">
              {error}
            </b>
          </Panel>
        )}

        {!draft && !reading && (
          <Action wide onClick={() => fileRef.current?.click()}>
            Pick screenshots
          </Action>
        )}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => (void pickFiles(e.target.files), (e.target.value = ''))} />

        {draft && parsed && check && plan && (
          <>
            <Panel ink={check.ok ? '#8fdcb6' : '#ff9a76'}>
              <b className="k-lb hv-line">
                <Icon name={check.ok ? 'check' : 'help'} size={20} stroke={2.2} />
                {parsed.kind === 'routine' ? `Routine${parsed.title ? `: ${parsed.title}` : ''}` : check.ok ? 'Matches Hevy’s totals' : 'Does not match Hevy’s totals'}
              </b>
              <span className="k-q">
                Read: {check.sets.read} sets, {fmt(check.volume.read)} kg.
                {check.sets.hevy !== undefined || check.volume.hevy !== undefined ? ` Hevy: ${check.sets.hevy ?? '?'} sets, ${check.volume.hevy !== undefined ? fmt(check.volume.hevy) : '?'} kg.` : ' This page has no totals to check against.'}
              </span>
              {check.problems.map((p) => (
                <span key={p} className="k-q hv-warn">
                  {p}
                </span>
              ))}
              {parsed.kind === 'routine' && <span className="k-q">A routine has no date or time. Fill them in below.</span>}
            </Panel>

            {dup && (
              <Panel ink="#f2c46d">
                <b className="k-lb hv-line">
                  <Icon name="help" size={20} stroke={2.2} />
                  Already saved?
                </b>
                <span className="k-q">A workout on {fmtDayMonth(dup.date)} at {draft.time} is already in Health ({dup.session}). Saving this makes a second one.</span>
              </Panel>
            )}

            <Sect>When</Sect>
            <Panel ink="#9db4d6">
              <div className="hv-grid">
                <label className="hv-f">
                  <span className="hv-l">Date</span>
                  <input type="date" className="field hv-in wide" value={draft.date} max={dayKey()} onChange={(e) => edit((d) => ({ ...d, date: e.target.value }))} />
                </label>
                <label className="hv-f">
                  <span className="hv-l">Start time</span>
                  <input type="time" className="field hv-in wide" value={draft.time} onChange={(e) => edit((d) => ({ ...d, time: e.target.value }))} />
                </label>
                <label className="hv-f">
                  <span className="hv-l">Length, minutes</span>
                  <IntField className="field hv-in wide" label="Length in minutes" value={draft.minutes} onChange={(v) => edit((d) => ({ ...d, minutes: v }))} />
                </label>
                <div className="hv-f">
                  <span className="hv-l">Place</span>
                  <span className="hv-static">Gym</span>
                </div>
              </div>
              {(!draft.date || !draft.time || !draft.minutes) && <span className="k-q hv-warn">Fill in the date, start time and length.</span>}
            </Panel>

            <Sect>Which workout</Sect>
            <Panel ink="#c2b2ff">
              <label className="hv-f">
                <span className="hv-l">{guess?.session ? `Best match: ${guess.session.name} (${Math.round(guess.overlap * 100)}% of the exercises)` : 'No session matches well'}</span>
                <select className="hv-select" aria-label="Which workout" value={sessionId} onChange={(e) => edit((d) => ({ ...d, session: e.target.value }))}>
                  {gymSessions(plan).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id.length <= 3 ? `${s.id} · ${s.name}` : s.name}
                    </option>
                  ))}
                  <option value={OTHER_GYM_SESSION}>Other gym workout</option>
                </select>
              </label>
            </Panel>

            <Sect>Exercises</Sect>
            {draft.exercises.map((e, i) => (
              <Panel key={`${e.hevyName}-${i}`} ink="#ede6da">
                <b className="k-lb">{e.hevyName}</b>
                <label className="hv-f">
                  <span className="hv-l">Counts as{e.closeMatch ? ' (closest match, please check)' : ''}</span>
                  <select className="hv-select" aria-label={`${e.hevyName} counts as`} value={e.pick} onChange={(ev) => editEx(i, (x) => ({ ...x, pick: ev.target.value, closeMatch: false }))}>
                    {['In your plan', 'In your library', 'Used before', 'Known from Hevy'].map((g) => {
                      const items = options.filter((o) => o.group === g);
                      return items.length ? (
                        <optgroup key={g} label={g}>
                          {items.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </optgroup>
                      ) : null;
                    })}
                    <option value={NEW}>New exercise</option>
                  </select>
                </label>
                {e.pick === NEW && (
                  <div className="hv-new">
                    <label className="hv-f">
                      <span className="hv-l">Name</span>
                      <input className="field hv-in wide" value={e.newName} onChange={(ev) => editEx(i, (x) => ({ ...x, newName: ev.target.value }))} />
                    </label>
                    <label className="hv-f">
                      <span className="hv-l">What the number is</span>
                      <select className="hv-select" aria-label="Load kind" value={e.load} onChange={(ev) => editEx(i, (x) => ({ ...x, load: ev.target.value as LoadKind }))}>
                        <option value="stack">Machine or cable stack</option>
                        <option value="plates">Plates on a machine</option>
                        <option value="barbell">Barbell, total kg</option>
                        <option value="pair">Dumbbell, kg each</option>
                        <option value="body">Bodyweight</option>
                      </select>
                    </label>
                    <label className="hv-f">
                      <span className="hv-l">Counts</span>
                      <select className="hv-select" aria-label="Measure" value={e.measure} onChange={(ev) => editEx(i, (x) => ({ ...x, measure: ev.target.value as Measure }))}>
                        <option value="reps">Reps</option>
                        <option value="seconds">Seconds held</option>
                      </select>
                    </label>
                    <label className="hv-f">
                      <span className="hv-l">Trains (optional)</span>
                      <select className="hv-select" aria-label="What it trains" value={e.family} onChange={(ev) => editEx(i, (x) => ({ ...x, family: ev.target.value }))}>
                        <option value="">Not sure</option>
                        {FAMILY_CHOICES.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="k-q">Saved as “{idFromName(e.newName) || '…'}”.</span>
                  </div>
                )}
                <div className="hv-sets">
                  {e.sets.map((s, j) => (
                    <div key={s.key} className={s.unsure ? 'hv-set unsure' : 'hv-set'}>
                      <span className="hv-no">{j + 1}</span>
                      <DecField className="field hv-in" label={`Set ${j + 1} kilograms`} placeholder="kg" value={s.kg} onChange={(v) => editEx(i, (x) => ({ ...x, sets: x.sets.map((y) => (y.key === s.key ? { ...y, kg: v, unsure: undefined } : y)) }))} />
                      <IntField className="field hv-in" label={e.measure === 'seconds' ? `Set ${j + 1} seconds` : `Set ${j + 1} reps`} placeholder={e.measure === 'seconds' ? 'sec' : 'reps'} value={s.n} onChange={(v) => editEx(i, (x) => ({ ...x, sets: x.sets.map((y) => (y.key === s.key ? { ...y, n: v, unsure: undefined } : y)) }))} />
                      <button type="button" className="hv-x" aria-label={`Remove set ${j + 1}`} onClick={() => editEx(i, (x) => ({ ...x, sets: x.sets.filter((y) => y.key !== s.key) }))}>
                        <Icon name="close" size={20} stroke={2} />
                      </button>
                      {s.unsure && (
                        <span className="hv-why">
                          <Icon name="help" size={16} stroke={2} /> Check this row: {s.unsure}.
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <button type="button" className="hv-add" onClick={() => editEx(i, (x) => ({ ...x, sets: [...x.sets, { key: ++keySeq, setNo: x.sets.length + 1, kg: x.sets.at(-1)?.kg, n: undefined }] }))}>
                  + Add a set
                </button>
              </Panel>
            ))}

            {draft.cardio.length > 0 && <Sect>Cardio</Sect>}
            {draft.cardio.map((c, i) => (
              <Panel key={`${c.name}-${i}`} ink="#8fdcb6">
                <b className="k-lb">{c.name}</b>
                <div className="hv-grid">
                  <label className="hv-f">
                    <span className="hv-l">Kilometres</span>
                    <DecField className="field hv-in wide" label={`${c.name} kilometres`} value={c.km} onChange={(v) => edit((d) => ({ ...d, cardio: d.cardio.map((x, j) => (j === i ? { ...x, km: v } : x)) }))} />
                  </label>
                  <label className="hv-f">
                    <span className="hv-l">Minutes</span>
                    <DecField className="field hv-in wide" label={`${c.name} minutes`} value={c.minutes} onChange={(v) => edit((d) => ({ ...d, cardio: d.cardio.map((x, j) => (j === i ? { ...x, minutes: v } : x)) }))} />
                  </label>
                </div>
                <button type="button" className="hv-add" onClick={() => edit((d) => ({ ...d, cardio: d.cardio.filter((_, j) => j !== i) }))}>
                  Remove this
                </button>
                <span className="k-q">Goes in the session notes for now.</span>
              </Panel>
            ))}

            <button type="button" className="hv-add" onClick={() => fileRef.current?.click()}>
              + Add another screenshot of this workout
            </button>
          </>
        )}
      </div>

      {draft && (
        <div className="hv-save">
          <Action wide disabled={!ready} onClick={save}>
            {saving ? 'Saving…' : `Save the workout${sets ? ` (${sets} sets)` : ''}`}
          </Action>
        </div>
      )}
    </div>
  );
}

/** Exercises with sets on record that the plan does not have, newest name first. */
function usedBefore(sets: SetEntry[], plan: PlanDef | undefined): { id: string; name: string }[] {
  const inPlan = new Set(plan ? allExercises(plan).map((e) => e.id) : []);
  const byId = new Map<string, string>();
  for (const s of sets) if (!inPlan.has(s.exerciseId)) byId.set(s.exerciseId, s.exercise);
  return [...byId].map(([id, name]) => ({ id, name }));
}
