// One saved workout (board 5): the numbers, a replay, and every set as a block you can tap to correct.
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { bump, deleteSet, logSet, patchSession } from '../../db/actions';
import { db, uid } from '../../db/db';
import { remarkWorkout, removeWorkout, restoreWorkout } from '../../db/pastWorkout';
import { cardioText } from '../../domain/cardio';
import { fmtDayLong, fmtInt, fmtTime } from '../../domain/format';
import { fmtKg } from '../../domain/loads';
import { loadWords } from '../../domain/setText';
import { loggedLater } from '../../domain/trainingChecks';
import { heavier } from '../../domain/trainLog';
import type { SetEntry } from '../../domain/types';
import { back, go, useRoute } from '../../router';
import { askConfirm } from '../../ui/Confirm';
import { useToast } from '../../ui/Toasts';
import { sessionStats } from '../SessionDone';
import { Stepper } from './Log';
import { WorkoutNote } from './Note';
import { nSets, PainChips, sessionName, TrainPage, useTrain } from './shared';

const SIDE = { L: 'left', R: 'right', both: '' };
const valueOf = (s: SetEntry) => s.reps ?? s.seconds ?? 0;
const words = (s: SetEntry) => `${s.loadKg !== null ? `${loadWords(s.loadKg, s.loadUnit)} × ` : ''}${valueOf(s)}${s.seconds !== undefined ? ' s' : s.loadKg === null ? ' reps' : ''}`;

export function SavedWorkoutPage() {
  const t = useTrain();
  const toast = useToast();
  const { params } = useRoute();
  const id = params.get('id') ?? '';
  const cardio = useLiveQuery(() => db.cardio.where('sessionId').equals(id).toArray(), [id]);
  const [open, setOpen] = useState<SetEntry | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (id) void bump('session-details', { value: id });
  }, [id]);
  const count = t ? t.sets.filter((s) => s.sessionId === id && !s.skipped).length : 0;
  useEffect(() => {
    if (shown === null) return;
    if (shown >= count) {
      const end = setTimeout(() => setShown(null), 900);
      return () => clearTimeout(end);
    }
    const next = setTimeout(() => setShown(shown + 1), 320);
    return () => clearTimeout(next);
  }, [shown, count]);

  if (!t) return <TrainPage title="Workout">{null}</TrainPage>;
  const session = t.sessions.find((s) => s.id === id && s.status === 'done');
  if (!session) {
    return (
      <TrainPage title="Workout">
        <div className="lk-pad tl-col">
          <p>This workout isn’t here any more.</p>
          <button type="button" className="lk-btn main" onClick={() => back('/train')}>Back</button>
        </div>
      </TrainPage>
    );
  }
  const mine = t.sets.filter((s) => s.sessionId === id && !s.skipped).sort((a, b) => a.at - b.at);
  const skipped = t.sets.filter((s) => s.sessionId === id && s.skipped).length;
  const stats = sessionStats(mine, t.plan);
  const order = [...new Set(mine.map((s) => s.exerciseId))];
  const flags = t.plan?.flags.filter((f) => f.when === 'session') ?? [];
  const picked = session.flags ?? [];

  // A corrected workout gets its record marks worked out again, from what is now saved.
  const change = async (next: SetEntry) => {
    await logSet(next);
    await remarkWorkout(id);
    setOpen(null);
  };
  const drop = async (set: SetEntry) => {
    await deleteSet(set.id);
    await remarkWorkout(id);
    setOpen(null);
    toast({ text: 'Set deleted.', action: { label: 'Undo', run: () => void logSet(set).then(() => remarkWorkout(id)) } });
  };
  const remove = async () => {
    if (!(await askConfirm({ title: 'Delete this workout?', body: 'Its sets leave your records and totals. You can undo it straight after.', yes: 'Delete', danger: true }))) return;
    const gone = await removeWorkout(id);
    if (!gone) return;
    toast({ text: 'Workout deleted.', action: { label: 'Undo', run: () => void restoreWorkout(gone) } });
    back('/train');
  };

  return (
    <TrainPage title={sessionName(t.plan, session.session)} sub={`${fmtDayLong(session.date)}${loggedLater(mine) ? '' : ` · ${fmtTime(session.startedAt)}`}`}>
      <div className="tl-log-page">
        <div className="tl-totals">
          <div><b>{stats.sets}</b><small>{stats.sets === 1 ? 'set' : 'sets'}</small></div>
          <div><b>{fmtInt(stats.kg)}</b><small>kg moved</small></div>
          <div className={stats.records ? 'gold' : ''}><b>{stats.records}</b><small>{stats.records === 1 ? 'record' : 'records'}</small></div>
        </div>
        <button type="button" className="lk-btn main" disabled={shown !== null || !mine.length} onClick={() => setShown(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? mine.length : 0)}>
          {shown === null ? 'Replay the sets' : `Set ${Math.min(shown, mine.length)} of ${mine.length}`}
        </button>

        {order.map((exId) => {
          const sets = mine.filter((s) => s.exerciseId === exId);
          const top = Math.max(1, ...sets.map((s) => s.loadKg ?? valueOf(s)));
          const best = [...sets].filter((s) => !s.drop).sort(heavier)[0];
          const last = sets[sets.length - 1];
          return (
            <section className="tl-hx" key={exId}>
              <h2>{sets[0].exercise}</h2>
              {sets.map((s) => {
                const hidden = shown !== null && mine.indexOf(s) >= shown;
                const tag = [s.mark === '!!' ? 'Record' : s === best && sets.length > 1 ? 'Best set' : s.drop ? 'Drop set' : '', s.discomfort ? `${s.discomfort[0].toUpperCase()}${s.discomfort.slice(1)} felt off` : ''].filter(Boolean).join(', ');
                return open?.id === s.id ? (
                  <Editor key={s.id} set={open} onChange={setOpen} onSave={() => void change(open)} onCancel={() => setOpen(null)} onDelete={mine.length > 1 ? () => void drop(s) : undefined} />
                ) : (
                  <button type="button" key={s.id} className={`tl-block${s.mark === '!!' ? ' gold' : ''}${hidden ? ' hidden' : ''}`} style={{ width: `${30 + ((s.loadKg ?? valueOf(s)) / top) * 70}%` }} onClick={() => setOpen(s)}>
                    <span>{words(s)}{s.side === 'both' ? '' : `, ${SIDE[s.side]}`}</span>
                    {tag && <small>{tag}</small>}
                  </button>
                );
              })}
              {open && open.exerciseId === exId && !sets.some((s) => s.id === open.id) ? (
                <Editor set={open} onChange={setOpen} onSave={() => void change(open)} onCancel={() => setOpen(null)} />
              ) : (
                <button type="button" className="lk-btn" onClick={() => setOpen({ ...last, id: uid(), setNo: last.setNo + 1, at: last.at + 1, mark: undefined, drop: undefined })}>
                  Add a set
                </button>
              )}
            </section>
          );
        })}
        {!mine.length && <p>No sets saved in this workout.</p>}
        {mine.length > 0 && <small>Tap a set to change it.</small>}
        {skipped > 0 && <small>{nSets(skipped)} marked skipped.</small>}
        {(cardio ?? []).map((c) => <p key={c.id}>Cardio: {cardioText(c)}</p>)}
        <WorkoutNote key={id} session={session} />
        {flags.length > 0 && (
          <section className="tl-hx">
            <h3>Anything hurt?</h3>
            <div className="lk-acts">
              {flags.map((f) => (
                <button type="button" className="lk-btn" key={f.id} aria-pressed={picked.includes(f.id)} onClick={() => void patchSession(id, { flags: picked.includes(f.id) ? picked.filter((x) => x !== f.id) : [...picked, f.id] })}>{f.label}</button>
              ))}
            </div>
          </section>
        )}
        <button type="button" className="lk-btn" onClick={() => go('/session/done', { id })}>Open the receipt</button>
        <button type="button" className="tl-quiet" onClick={() => void remove()}>Delete this workout</button>
      </div>
    </TrainPage>
  );
}

function Editor({ set, onChange, onSave, onCancel, onDelete }: { set: SetEntry; onChange: (s: SetEntry) => void; onSave: () => void; onCancel: () => void; onDelete?: () => void }) {
  const field = set.seconds !== undefined ? 'seconds' : 'reps';
  const word = field === 'seconds' ? 'Seconds' : 'Reps';
  const [kg, setKg] = useState(set.loadKg === null ? '' : String(set.loadKg));
  const [val, setVal] = useState(String(valueOf(set)));
  const typeKg = (v: string) => {
    setKg(v);
    onChange({ ...set, loadKg: v.trim() === '' || Number.isNaN(Number(v)) ? set.loadKg : Number(v) });
  };
  const typeVal = (v: string) => {
    setVal(v);
    onChange({ ...set, [field]: Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : valueOf(set) });
  };
  const bad = !(Number.isInteger(Number(val)) && Number(val) > 0) || (set.loadKg !== null && !(kg.trim() !== '' && Number(kg) >= 0));
  return (
    <div className="tl-edit">
      {set.loadKg !== null && (
        <Stepper label={`Load${set.loadUnit ? '' : ' in kg'}`} less="Less load" more="More load" mode="decimal" value={kg} onType={typeKg} onBump={(d) => typeKg(fmtKg(Math.max(0, (Number(kg) || 0) + d * (set.loadUnit ? 1 : 2.5))))} />
      )}
      <Stepper label={word} less={`Fewer ${word.toLowerCase()}`} more={`More ${word.toLowerCase()}`} mode="numeric" value={val} onType={typeVal} onBump={(d) => typeVal(String(Math.max(1, (Number(val) || 0) + d)))} />
      <PainChips value={set.discomfort} onChange={(discomfort) => onChange({ ...set, discomfort })} />
      {bad && <p className="tl-err" role="alert">Fill in both numbers first.</p>}
      <button type="button" className="lk-btn main" disabled={bad} onClick={onSave}>Save the set</button>
      <div className="lk-pair">
        <button type="button" className="lk-btn" onClick={onCancel}>Cancel</button>
        {onDelete && <button type="button" className="lk-btn" onClick={onDelete}>Delete set</button>}
      </div>
    </div>
  );
}
