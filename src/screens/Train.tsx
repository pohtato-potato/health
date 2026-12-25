// Train (board 5): your body this week, one button to log, then the week's muscles, your plan and progress.
import { useState } from 'react';
import { discardSession, finishSession, markSetsSkipped, patchSettings } from '../db/actions';
import { db } from '../db/db';
import { addDays, daysBetween, weekStart } from '../domain/dates';
import { contextOf } from '../domain/context';
import { HALF_RULES, lighterCase, lighterOn } from '../domain/deload';
import { fmtDayMonth } from '../domain/format';
import { weeklyHardSets } from '../domain/muscles';
import { OTHER_GYM_SESSION } from '../domain/hevy/save';
import { findSession, hasGym, placeOfSession, realSets, valueOfSet, type PlanDef } from '../domain/plan';
import { removeExercise } from '../domain/planEdit';
import { sessionQuality } from '../domain/sessionQuality';
import { loadWords } from '../domain/setText';
import { neglectedExercises, suspiciousSets } from '../domain/trainingChecks';
import { doneCount, lifts, newDraft, QUICK, setsByWeek, workoutsOnly, type Lift } from '../domain/trainLog';
import { suggestNext, weekOf } from '../domain/trainWeek';
import type { TrainingSession } from '../domain/types';
import { MUSCLES, type MuscleId } from '../domain/types';
import { Field } from '../look/Page';
import { go } from '../router';
import { nextUp, triggersMet, weeksFor } from '../state/derived';
import { askConfirm } from '../ui/Confirm';
import { BodyFigure, SCALE, SCALE_WORDS, step } from './train/Body';
import { draftExercises, loadDraft } from './train/draft';
import { Chevron, nSets, sessionName, TRAIN_HUE, TrainPage, useTrain } from './train/shared';
import { WORKOUT_NAME, workoutKey } from '../ui/inks';

/** A session's short name: its id when the plan uses codes (G1, H2), else its name. A gym workout from Hevy outside the plan is saved as "G", which reads as "Gym". */
export const codeOf = (plan: PlanDef, id: string) => {
  const k = workoutKey(id);
  if (!k && id === OTHER_GYM_SESSION && !findSession(plan, id)) return 'Gym';
  return k ? WORKOUT_NAME[k] : id.length <= 3 ? id : findSession(plan, id)?.name ?? id;
};

/** A weight kept for next time: used when that exercise is next started, until a set of it is logged. */
export function keepWeight(exId: string, kg: number) {
  return patchSettings((s) => ({ loadNext: { ...s.loadNext, [exId]: { kg, at: Date.now() } } }));
}

const MUSCLE_NAMES: Record<MuscleId, string> = { chest: 'Chest', 'upper-back': 'Upper back', lats: 'Lats', 'front-delts': 'Front shoulders', 'side-delts': 'Side shoulders', 'rear-delts': 'Rear shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves' };

const SIDE = { L: ', left', R: ', right', both: '' };
const liftName = (l: Lift) => `${l.last.exercise}${SIDE[l.last.side]}`;
const setWords = (l: Lift['last']) => `${l.loadKg !== null ? `${loadWords(l.loadKg, l.loadUnit)} × ` : ''}${valueOfSet(l) ?? 0}${l.seconds !== undefined ? ' s' : l.loadKg === null ? ' reps' : ''}`;

export function Train() {
  const t = useTrain();
  const [allMuscles, setAll] = useState(false);
  if (!t) return <TrainPage>{null}</TrainPage>;
  const { settings, sessions, sets, days, body, today, plan } = t;
  const real = realSets(sets);
  const finished = workoutsOnly(sessions.filter((s) => s.status === 'done')).sort((a, b) => a.startedAt - b.startedAt);
  const active = sessions.find((s) => s.status === 'active');
  const from = weekStart(today);
  const thisWeek = finished.filter((s) => s.date >= from && s.date <= addDays(from, 6)).length;
  const weeks = setsByWeek(sets, today);
  const total = weeks[3].n;
  const hard = plan ? weeklyHardSets(sets, plan, from) : {};
  const muscles = MUSCLES.map((m) => ({ m, n: Math.round((hard[m] ?? 0) * 10) / 10 })).sort((a, b) => b.n - a.n);
  const most = muscles[0];
  const none = muscles.filter((x) => !x.n).map((x) => MUSCLE_NAMES[x.m].toLowerCase());
  const bodyLabel = total ? `Front and back of the body, brighter where you did more sets this week. Most: ${MUSCLE_NAMES[most.m].toLowerCase()}, ${nSets(most.n)}.${none.length ? ` None yet: ${none.join(', ')}.` : ''}` : 'Front and back of the body. No sets this week yet.';

  const top = (
    <header className="lk-hd">
      <div className="lk-hd-name">
        <h1>Train</h1>
        <small>{finished.length ? `${fmtDayMonth(from)} to ${fmtDayMonth(addDays(from, 6))}, ${thisWeek} ${thisWeek === 1 ? 'workout' : 'workouts'}` : 'No workouts yet'}</small>
      </div>
      {finished.length > 0 && <button type="button" className="lk-btn" onClick={() => go('/train/history')}>History</button>}
    </header>
  );

  if (!plan) {
    return (
      <TrainPage>
        {top}
        <div className="lk-pad tl-col">
          <p>Add a plan, and Train logs it for you.</p>
          <button type="button" className="lk-btn main" onClick={() => go('/plan')}>Add a plan</button>
          <button type="button" className="lk-btn" onClick={() => go('/hevy')}>Import from Hevy</button>
        </div>
      </TrainPage>
    );
  }

  const gym = hasGym(plan);
  const week = weekOf(plan, finished, today, weeksFor(settings, finished, today, days).perWeek);
  const loopNext = (place: 'home' | 'gym') => nextUp(settings, finished, real, days, false, place, body)?.sessionId ?? week.slots[0]?.sessionId ?? plan.sessions[0].id;
  const next = suggestNext(plan, week, finished, loopNext);
  const draft = loadDraft(next) ?? newDraft(today, next, []);
  const draftDone = doneCount(draft, draftExercises(plan, draft, t));
  const name = sessionName(plan, next);
  const label = draftDone ? `Resume ${name}, ${nSets(draftDone)} in` : finished.length ? `Log ${name}` : 'Log your first workout';
  const doneToday = finished.filter((s) => s.date === today).pop();
  const slotIds = week.slots.map((s) => s.sessionId);
  const triggers = triggersMet(plan, real);
  const lighterNow = lighterOn(settings.lighterWeek, today);
  const lighter = lighterCase({ sessions, sets, days, body, occasions: settings.occasions, lighterWeek: settings.lighterWeek }, today);
  const latest = lifts(sets, sessions);
  const tallest = Math.max(1, ...weeks.map((w) => w.n));

  return (
    <TrainPage>
      {top}
      {active && <Unfinished session={active} />}
      {doneToday && !draftDone && (
        <div className="tl-done">
          <h2>{sessionName(plan, doneToday.session)} done, {nSets(real.filter((s) => s.sessionId === doneToday.id && !s.drop).length)}</h2>
          <div className="lk-pair">
            <button type="button" className="lk-btn" onClick={() => go('/session/done', { id: doneToday.id })}>Open the receipt</button>
            <button type="button" className="lk-btn" onClick={() => go('/session/log', { s: next })}>Log {name}</button>
          </div>
        </div>
      )}
      <BodyFigure sets={hard} total={total} label={bodyLabel} />
      <div className="tl-scale" aria-label="Colours show sets per muscle">
        {SCALE_WORDS.map((w, i) => <span key={w}><i style={{ background: SCALE[i] }} />{w}</span>)}
      </div>
      <div className="tl-lead">
        {(!doneToday || draftDone > 0) && <button type="button" className={`lk-btn main tl-log${label.length > 24 ? ' long' : ''}`} onClick={() => go('/session/log', { s: next })}>{label}</button>}
        <button type="button" className="lk-btn" onClick={() => go('/hevy')}>Import from Hevy</button>
        <button type="button" className="lk-btn" onClick={() => go('/session/log', { s: QUICK })}>Log an exercise</button>
      </div>
      {!finished.length && <p className="lk-pad">Your body lights up here as you save sets.</p>}

      {triggers.map((tr) => (
        <div className="tl-card" key={tr.id}><h3>{tr.title}</h3><p>{tr.message}</p></div>
      ))}
      {lighterNow ? (
        <div className="tl-card"><h3>Lighter week</h3><p>Same exercises: {HALF_RULES.toLowerCase()} Until {fmtDayMonth(settings.lighterWeek!.to)}.</p></div>
      ) : lighter.due && (!settings.lighterDismissed || daysBetween(settings.lighterDismissed, today) >= 7) && (
        <div className="tl-card">
          <h3>A lighter week?</h3>
          {lighter.evidence.map((e) => <p key={e}>{e}</p>)}
          <p>A lighter week keeps the same exercises: {HALF_RULES.toLowerCase()} Your call.</p>
          <div className="lk-pair">
            <button type="button" className="lk-btn" onClick={() => void patchSettings({ lighterDismissed: today })}>Not now</button>
            <button type="button" className="lk-btn" onClick={() => void patchSettings({ lighterWeek: { from: today, to: addDays(today, 6) } })}>Take it</button>
          </div>
        </div>
      )}
      <Tidy t={t} />

      {finished.length > 0 && (
        <Field name="Sets this week" hue={TRAIN_HUE}>
          {muscles.slice(0, allMuscles ? muscles.length : 4).map(({ m, n }) => (
            <div className="tl-mrow" key={m}>
              <span>{MUSCLE_NAMES[m]}</span>
              <i aria-hidden="true">{n > 0 && <b style={{ width: `${Math.min(100, Math.max(3, (n / 9) * 100))}%`, background: SCALE[step(n)] }} />}</i>
              <em>{n}</em>
            </div>
          ))}
          <small className="tl-note">A set counts half for a muscle that only helps, so 6.5 means six sets and one half.</small>
          <button type="button" className="lk-btn tl-wide" aria-expanded={allMuscles} onClick={() => setAll(!allMuscles)}>{allMuscles ? 'Show the top four' : 'All 14 muscles'}</button>
        </Field>
      )}

      <Field name="Your plan" hue={TRAIN_HUE} end={<button type="button" className="lk-btn" onClick={() => go('/plan')}>Open</button>}>
        {plan.sessions.filter((s) => slotIds.includes(s.id) || s.id === next).map((s) => {
          const done = week.slots.find((w) => w.sessionId === s.id)?.done;
          const word = s.id === next ? 'Next' : done ? `Done on ${fmtDayMonth(done.date)}` : 'Later this week';
          return (
            <button type="button" className="lk-ln" key={s.id} onClick={() => go('/session/log', { s: s.id })}>
              <span className={`tl-plate${s.id === next ? ' on' : ''}`} aria-hidden="true">{s.id.length <= 3 ? s.id : s.name[0]}</span>
              <span>{s.name}<small>{word}{gym ? `, ${placeOfSession(plan, s.id) === 'gym' ? 'gym' : 'home'}` : ''}</small></span>
              <Chevron />
            </button>
          );
        })}
        {plan.sessions.filter((s) => !slotIds.includes(s.id) && s.id !== next).map((s) => (
          <button type="button" className="lk-ln" key={s.id} onClick={() => go('/session/log', { s: s.id })}>
            <span className="tl-plate" aria-hidden="true">{s.name[0]}</span>
            <span>{s.name}<small>Extra, when you want it</small></span>
            <Chevron />
          </button>
        ))}
      </Field>

      {latest.length > 0 && (
        <Field name="Progress" hue={TRAIN_HUE} end={<button type="button" className="lk-btn" onClick={() => go('/train/lifts')}>All lifts</button>}>
          <h3>Sets by week</h3>
          <div className="tl-wk4">
            {weeks.map((w, i) => (
              <div key={w.from}>
                <b>{w.n}</b>
                <div aria-hidden="true"><i className={i === 3 ? 'now' : ''} style={{ height: `${(w.n / tallest) * 100}%` }} /></div>
                <small>{i === 3 ? 'Now' : fmtDayMonth(w.from)}</small>
              </div>
            ))}
          </div>
          <h3>Latest lifts</h3>
          {latest.slice(0, 3).map((l) => {
            const record = l.tops.length > 1 && l.last.mark === '!!';
            const line = record ? `A record, on ${fmtDayMonth(l.last.date)}` : l.best === l.last ? `On ${fmtDayMonth(l.last.date)}` : `Best is ${setWords(l.best)}, on ${fmtDayMonth(l.best.date)}`;
            return (
              <button type="button" className="lk-ln" key={l.key} onClick={() => go('/guide', { ex: l.last.exerciseId })}>
                <span>{liftName(l)}<b className={`tl-lift${record ? ' gold' : ''}`}>{setWords(l.last)}</b><small>{line}</small></span>
                <Chevron />
              </button>
            );
          })}
        </Field>
      )}
      <div className="lk-pad"><button type="button" className="lk-btn tl-wide" onClick={() => go('/football/bounties')}>Football bounties</button></div>
    </TrainPage>
  );
}

/** A workout left open by the old live screen: keep its sets, or throw it away. Nothing is lost by waiting. */
function Unfinished({ session }: { session: TrainingSession }) {
  const t = useTrain();
  const [busy, setBusy] = useState(false);
  if (!t) return null;
  const mine = t.sets.filter((s) => s.sessionId === session.id);
  const n = realSets(mine).filter((s) => !s.drop).length;
  const finish = async () => {
    setBusy(true);
    const day = (d: string) => t.days.find((x) => x.date === d);
    const end = Math.max(session.startedAt, ...mine.map((s) => s.at));
    await finishSession(session.id, session.flags ?? [], session.notes ?? '', sessionQuality(mine), contextOf(session, day(session.date), day(addDays(session.date, -1)), t.settings), end);
    await db.sessions.update(session.id, { activeRest: null, liveSet: null });
    go('/session/done', { id: session.id });
  };
  const drop = async () => {
    if (await askConfirm({ title: 'Throw this workout away?', body: mine.length ? `Its ${nSets(mine.length)} go too. This cannot be undone.` : 'Nothing is logged in it.', yes: 'Throw it away', danger: true })) await discardSession(session.id);
  };
  return (
    <div className="tl-card open">
      <h2>A workout is still open</h2>
      <p>{sessionName(t.plan, session.session)}, {fmtDayMonth(session.date)}. {n ? `${nSets(n)} saved.` : 'No sets saved.'}</p>
      {n > 0 && <button type="button" className="lk-btn main" disabled={busy} onClick={() => void finish()}>Finish and keep {nSets(n)}</button>}
      <button type="button" className="lk-btn" disabled={busy} onClick={() => void drop()}>{n ? 'Throw it away' : 'Close it'}</button>
    </div>
  );
}

/** Housekeeping the log needs: sets that look unfinished, and exercises that keep getting left out. */
function Tidy({ t }: { t: NonNullable<ReturnType<typeof useTrain>> }) {
  const { settings, sessions, sets, plan } = t;
  if (!plan) return null;
  const real = realSets(sets);
  const odd = suspiciousSets(real, settings.keptSets);
  const left = neglectedExercises(plan, sessions, real, 3, settings.neglectDismissed);
  return (
    <>
      {odd.length > 0 && (
        <div className="tl-card">
          <h3>Sets that look unfinished</h3>
          <p>{odd.length} saved {odd.length === 1 ? 'set looks' : 'sets look'} like a placeholder. They count toward records and volume until skipped.</p>
          <p>{odd.slice(0, 8).map((s) => `${fmtDayMonth(s.date)}: ${s.exercise} ${s.loadKg ? `${loadWords(s.loadKg, s.loadUnit)} × ` : '× '}${valueOfSet(s) ?? 0}`).join(' · ')}</p>
          <div className="lk-pair">
            <button type="button" className="lk-btn" onClick={() => void patchSettings((s) => ({ keptSets: [...(s.keptSets ?? []), ...odd.map((x) => x.id)] }))}>They’re real</button>
            <button type="button" className="lk-btn" onClick={async () => { if (await askConfirm({ title: `Mark ${nSets(odd.length)} skipped?`, body: 'They stay in the workout as skipped and leave records, volume and progression.', yes: 'Mark skipped' })) await markSetsSkipped(odd.map((x) => x.id)); }}>Mark skipped</button>
          </div>
        </div>
      )}
      {left.map((n) => (
        <div className="tl-card" key={n.exerciseId}>
          <h3>Always skipped</h3>
          <p>{n.name} was left out of the last {n.missed} {sessionName(plan, n.sessionId)} workouts.</p>
          <div className="lk-acts">
            <button type="button" className="lk-btn" onClick={() => void patchSettings((s) => ({ neglectDismissed: { ...s.neglectDismissed, [n.exerciseId]: Date.now() } }))}>Keep it</button>
            <button type="button" className="lk-btn" onClick={() => go('/plan')}>Move or swap</button>
            {!plan.flags.some((f) => f.swap && (f.swap.from === n.exerciseId || f.swap.to === n.exerciseId)) && findSession(plan, n.sessionId) && (
              <button type="button" className="lk-btn" onClick={async () => {
                if (await askConfirm({ title: `Drop ${n.name} from the plan?`, body: 'Its history stays. You can add it back in the plan.', yes: 'Drop it' }))
                  await patchSettings((s) => (s.plan ? { plan: { ...s.plan, sessions: s.plan.sessions.map((x) => (x.id === n.sessionId ? removeExercise(x, n.exerciseId) : x)) } } : {}));
              }}>Drop it</button>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
