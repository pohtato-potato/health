// The receipt (board 5): straight after saving, today's record first, then each lift against last time.
import { useState } from 'react';
import { patchSession } from '../../db/actions';
import { removeWorkout } from '../../db/pastWorkout';
import { fmtDayMonth } from '../../domain/format';
import { fmtKg } from '../../domain/loads';
import { findExercise, valueOfSet } from '../../domain/plan';
import { loadWords } from '../../domain/setText';
import { heavier, lifts, liftKey, type Lift, type LogDraft } from '../../domain/trainLog';
import type { SetEntry } from '../../domain/types';
import { Field } from '../../look/Page';
import { go, useRoute } from '../../router';
import { useToast } from '../../ui/Toasts';
import { HabitLine } from '../football/HabitLine';
import { needsPledge, PledgePage } from '../Pledge';
import { keepDraft } from './draft';
import { WorkoutNote } from './Note';
import { UNDO_KEY } from './Log';
import { nSets, sessionName, TRAIN_HUE, TrainPage, useTrain } from './shared';

const SIDE = { L: ', left', R: ', right', both: '' };

function readUndo(id: string): LogDraft | undefined {
  try {
    const u = JSON.parse(localStorage.getItem(UNDO_KEY) ?? 'null') as { id: string; draft: LogDraft } | null;
    return u?.id === id ? u.draft : undefined;
  } catch {
    return undefined;
  }
}

/** How today's top set compares with the workout before. */
function against(l: Lift, mine: SetEntry): { words: string; up: boolean } {
  const before = l.tops[l.tops.findIndex((s) => s.sessionId === mine.sessionId) - 1];
  if (!before) return { words: 'First time', up: false };
  const kg = +((mine.loadKg ?? 0) - (before.loadKg ?? 0)).toFixed(3);
  const n = (valueOfSet(mine) ?? 0) - (valueOfSet(before) ?? 0);
  const sign = (x: number) => (x > 0 ? '+' : '−');
  const up = heavier(mine, before) < 0;
  if (kg) return { words: `${sign(kg)}${fmtKg(Math.abs(kg))} ${mine.loadUnit === 'plates' ? 'plates' : 'kg'}`, up };
  if (n) return { words: `${sign(n)}${Math.abs(n)} ${mine.seconds !== undefined ? 's' : Math.abs(n) === 1 ? 'rep' : 'reps'}`, up };
  return { words: 'Level', up: false };
}

export function Receipt() {
  const t = useTrain();
  const { params } = useRoute();
  const toast = useToast();
  const [pledging, setPledging] = useState(false);
  if (!t) return <TrainPage title="Workout saved">{null}</TrainPage>;
  const session = t.sessions.find((s) => s.id === params.get('id') && s.status === 'done');
  if (!session) {
    return (
      <TrainPage title="Workout">
        <div className="lk-pad tl-col">
          <p>This workout isn’t here any more.</p>
          <button type="button" className="lk-btn main tl-blue" onClick={() => go('/train', undefined, { replace: true })}>Go to Train</button>
        </div>
      </TrainPage>
    );
  }
  if (pledging) return <PledgePage date={session.date} onDone={() => go('/train', undefined, { replace: true })} />;

  const mine = t.sets.filter((s) => s.sessionId === session.id && !s.skipped && !s.drop);
  const all = lifts(t.sets.filter((s) => s.date <= session.date), t.sessions.filter((s) => s.startedAt <= session.startedAt || s.id === session.id));
  const rows = all.map((l) => ({ l, top: l.tops.find((s) => s.sessionId === session.id) })).filter((r): r is { l: Lift; top: SetEntry } => !!r.top).sort((a, b) => a.top.at - b.top.at);
  const records = mine.filter((s) => s.mark === '!!').sort(heavier);
  const record = records.find((s) => all.some((l) => l.key === liftKey(s)));
  const lift = record && all.find((l) => l.key === liftKey(record))!;
  const flags = t.plan?.flags.filter((f) => f.when === 'session') ?? [];
  const picked = session.flags ?? [];
  // What a tick does and what tomorrow's morning log will ask, then the plan's advice for the ticked ones.
  const nameOf = (id: string) => (t.plan && findExercise(t.plan, id)?.name) ?? id;
  const exIds = new Set(mine.map((s) => s.exerciseId));
  const flagLines = [
    ...new Set([
      ...flags.filter((f) => f.swap).map((f) => `A ${f.group.toLowerCase()} tick swaps ${nameOf(f.swap!.from).toLowerCase()} for ${nameOf(f.swap!.to).toLowerCase()} in your next ${sessionName(t.plan, f.swap!.session)}.`),
      ...(t.plan?.flags.filter((f) => f.when === 'morning' && f.after?.some((x) => exIds.has(x))).map((f) => `Tomorrow's morning log asks: ${f.question ?? f.label}`) ?? []),
      ...flags.filter((f) => picked.includes(f.id) && f.advice).map((f) => f.advice!),
    ]),
  ];
  const draft = readUndo(session.id);
  const done = () => (session.date === t.today && needsPledge(t.days, session.date) ? setPledging(true) : go('/train', undefined, { replace: true }));
  const undo = async () => {
    await removeWorkout(session.id);
    if (draft) keepDraft({ ...draft, notes: session.notes, flags: session.flags });
    localStorage.removeItem(UNDO_KEY);
    toast({ text: 'Not saved after all. Your sets are back.' });
    go(draft ? '/session/log' : '/train', draft ? { s: draft.sessionId } : undefined, { replace: true });
  };

  return (
    <TrainPage>
      {record && lift && <RecordHero record={record} lift={lift} />}
      <div className={`lk-pad tl-saved${record ? '' : ' alone'}`}>
        <h1>Workout saved</h1>
        <p>{sessionName(t.plan, session.session)} · {nSets(mine.length)}{session.date === t.today ? '' : ` · ${fmtDayMonth(session.date)}`}</p>
        {records.length > 1 && <p className="tl-gold">{records.length} records this time.</p>}
      </div>
      <Field name={rows.some((r) => r.l.tops.length > 1) ? 'Against last time' : 'What you did'} hue={TRAIN_HUE}>
        {rows.map(({ l, top }) => {
          const a = against(l, top);
          return (
            <div className="lk-ln" key={l.key}>
              <span>{top.exercise}{SIDE[top.side]}<small>{top.loadKg !== null ? `${loadWords(top.loadKg, top.loadUnit)} × ` : ''}{valueOfSet(top)}{top.seconds !== undefined ? ' s' : ''}</small></span>
              <b className={top.mark === '!!' ? 'tl-gold' : a.up ? 'tl-up' : ''}>{a.words}</b>
            </div>
          );
        })}
        <button type="button" className="lk-btn main tl-blue tl-done-btn" onClick={done}>Done</button>
        <div className="lk-pair">
          <button type="button" className="lk-btn" onClick={() => go('/session/view', { id: session.id })}>Change it</button>
          {draft && <button type="button" className="lk-btn" onClick={() => void undo()}>Undo the save</button>}
        </div>
      </Field>
      {flags.length > 0 && (
        <Field name="Anything hurt?" hue={TRAIN_HUE}>
          <div className="lk-acts">
            {flags.map((f) => (
              <button type="button" className="lk-btn" key={f.id} aria-pressed={picked.includes(f.id)} onClick={() => void patchSession(session.id, { flags: picked.includes(f.id) ? picked.filter((x) => x !== f.id) : [...picked, f.id] })}>{f.label}</button>
            ))}
          </div>
          {flagLines.map((line) => <p key={line} className="tl-note">{line}</p>)}
        </Field>
      )}
      <div className="lk-pad"><WorkoutNote key={session.id} session={session} /></div>
      <div className="lk-pad"><HabitLine axis="Power" /></div>
    </TrainPage>
  );
}

function RecordHero({ record, lift }: { record: SetEntry; lift: Lift }) {
  const upTo = lift.tops.slice(0, lift.tops.findIndex((s) => s.sessionId === record.sessionId) + 1);
  const before = upTo.slice(0, -1).reduce<SetEntry | undefined>((a, b) => (!a || heavier(b, a) < 0 ? b : a), undefined);
  const first = upTo[0];
  const loaded = record.loadKg !== null;
  const assist = record.loadUnit?.startsWith('assist');
  const gained = before && loaded ? +(record.loadKg! - (before.loadKg ?? 0)).toFixed(3) : 0;
  const unit = record.seconds !== undefined ? 'seconds' : 'reps';
  const line = !before ? '' : gained && !assist ? `${fmtKg(gained)} ${record.loadUnit === 'plates' ? 'plates' : 'kg'} over your old best.` : gained ? `${fmtKg(-gained)} less help than your old best.` : `Your most ${unit} at this load.`;
  // At one unchanging load the climb is in the reps.
  const byLoad = loaded && new Set(upTo.slice(-9).map((s) => s.loadKg)).size > 1;
  const shown = upTo.slice(-9).map((s) => (byLoad ? s.loadKg ?? 0 : valueOfSet(s) ?? 0));
  const low = Math.min(...shown) * 0.7, span = Math.max(...shown) - low || 1;
  return (
    <div className="tl-rec">
      <p className="tl-rec-ex">{record.exercise}{SIDE[record.side]}</p>
      <b className="tl-rec-big">{loaded ? fmtKg(record.loadKg!) : valueOfSet(record)}</b>
      <p className="tl-rec-unit">{loaded ? `${record.loadUnit === 'plates' ? 'plates' : record.loadUnit === 'lb' ? 'lb' : 'kg'} × ${valueOfSet(record)}` : unit}</p>
      <h2>{gained > 0 && !assist ? 'Your strongest yet' : 'A new record'}</h2>
      {before && <p>{line} You started at {loaded ? loadWords(first.loadKg ?? 0, first.loadUnit) : `${valueOfSet(first)} ${unit}`} on {fmtDayMonth(first.date)}.</p>}
      {shown.length > 1 && (
        <svg viewBox={`0 0 ${shown.length * 36} 92`} role="img" aria-label={`Your top set each time: ${shown.join(', ')}`}>
          {shown.map((v, i) => {
            const h = 14 + ((v - low) / span) * 74;
            return <rect key={i} x={i * 36 + 3} y={92 - h} width="30" height={h} rx="6" fill={i === shown.length - 1 ? '#ffdc93' : '#8fbcff'} opacity={i === shown.length - 1 ? 1 : 0.4 + (i / shown.length) * 0.5} />;
          })}
        </svg>
      )}
    </div>
  );
}
