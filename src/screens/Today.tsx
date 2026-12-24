import { Suspense, lazy, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, dayKey, logHour } from '../domain/dates';
import { revealDue } from '../domain/creatures';
import { fmtDayShort, fmtDuration, fmtInt, fmtTime } from '../domain/format';
import { findSession } from '../domain/plan';
import { sleepMinutes, stepsGoal } from '../domain/rings';
import { plainFlagLine } from '../domain/voice';
import { addEntries, bump, deleteEntry, setTick } from '../db/actions';
import { db } from '../db/db';
import { reviewBridgeMeals } from '../db/bridgeApply';
import { readStorySeen } from './you/DueLines';
import { useActiveSession, useAllDays, useAllSets, useEntries, useEntriesBetween, useMeasurements, useNow, useSessions, useSettings, useToday, useBody } from '../db/hooks';
import { chipFor } from '../domain/statusChip';
import { weighInToCome } from '../domain/morningLog';
import { waistToCome } from '../domain/waistDue';
import { dueItems } from '../domain/dueLines';
import { doseSchedule, nextDose } from '../domain/medicines';
import { prefOn, type Meal } from '../domain/types';
import { MEAL_NAMES } from '../domain/types';
import { placeFor } from '../domain/places';
import { sameAsYesterday } from '../domain/usual';
import { tickFor } from '../domain/checklist';
import { tonight, recordGains } from '../domain/trainView';
import { RING_INK } from '../domain/ringMoments';
import { checklistSlots, dayRings, doneSessions, nextUp, recentFlag, swapSentence } from '../state/derived';
import { go, openSheet, useRoute } from '../router';
import { useKonami } from '../ui/useKonami';
import { useMoments } from '../ui/Moments';
import { useToast } from '../ui/Toasts';
import { Dial } from '../look/Dial';
import { Hold } from '../look/Hold';
import { Field, HUE, LookPage, PageTop } from '../look/Page';
import { useRingMoment } from './today/useRingMoment';
import { RecordsStrip } from './today/NextStrip';
import { OfficeUsual } from './today/OfficeUsual';
import { Banners } from './Banners';
import { OnThisDayCard } from './OnThisDay';
import { SeasonStrip } from '../ui/Theme';
import '../styles/today.css';

// Football's card loads with Football's data, apart from Today's own bundle.
const MatchToday = lazy(() => import('./today/MatchToday').then((m) => ({ default: m.MatchToday })));

const MEALS: Meal[] = ['breakfast', 'lunch', 'snacks', 'dinner'];
const RING = { kcal: '#ffb066', protein: '#c0a5ff', steps: '#a4f3cd', sleep: '#94cdff' } as const;
type Reading = keyof typeof RING;
const ORDER: Reading[] = ['kcal', 'protein', 'steps', 'sleep'];
/** The big reading starts on steps; the arrows turn it in this order. */
const TURN: Reading[] = ['steps', 'protein', 'kcal', 'sleep'];
const NAME: Record<Reading, string> = { kcal: 'Calories', protein: 'Protein', steps: 'Steps', sleep: 'Sleep' };
/** Where each number leads: food for calories and protein, the ring for steps, the morning log for sleep. */
const OPEN: Record<Reading, () => void> = { kcal: () => go('/food'), protein: () => go('/food'), steps: () => openSheet('steps'), sleep: () => openSheet('morning') };

export function Today() {
  const settings = useSettings();
  const today = useToday();
  const days = useAllDays();
  const entries = useEntries(today);
  const sessions = useSessions();
  const sets = useAllSets();
  const active = useActiveSession();
  const measurements = useMeasurements();
  const monthEntries = useEntriesBetween(addDays(today, -60), today);
  const body = useBody();
  const lastCheckIn = useLiveQuery(async () => (await db.checkins.toArray()).map((c) => c.date).sort().pop() ?? null, []);
  const bridgeMeals = useLiveQuery(reviewBridgeMeals, []);
  const toast = useToast();
  const route = useRoute();
  const nowMs = useNow(60_000);
  const { busy: momentShowing } = useMoments();
  const konami = useKonami(() => {
    void bump('konami');
    toast({ kicker: '↑ ↑ ↓ ↓ ← → ← →', text: 'Konami code accepted.', sub: 'Thirty lives not included. The Retro theme is yours.', tone: 'lavender' });
  });
  const [turn, setTurn] = useState(0);
  const [flash, setFlash] = useState({ colour: RING.steps as string, n: 0 });

  const day = days?.find((d) => d.date === today);
  const ringDay = settings && days && entries ? dayRings(settings, today, day, entries) : undefined;
  const rings = ringDay?.rings;
  const { playing, done: momentDone } = useRingMoment({
    date: today,
    closed: { kcal: !!rings?.kcal.closed, protein: !!rings?.protein.closed, steps: !!rings?.steps.closed, sleep: !!rings?.sleep.closed },
    hold: !rings || !!route.params.get('sheet') || momentShowing,
    rest: day?.status === 'sick' || day?.status === 'injured' || day?.status === 'break',
    momentsOn: !settings || prefOn(settings.prefs, 'moments'),
    ding: !!settings?.prefs.ding,
    buzzOn: !!settings?.prefs.buzz,
    quiet: !!settings && prefOn(settings.prefs, 'quietPublic'),
  });
  // A ring closing sends its colour across the light.
  useEffect(() => {
    if (!playing) return;
    setFlash((f) => ({ colour: playing.kind === 'ring' ? RING[playing.ring] ?? RING_INK[playing.ring] : '#ffdc93', n: f.n + 1 }));
    const t = window.setTimeout(momentDone, 1800);
    return () => window.clearTimeout(t);
  }, [playing, momentDone]);
  // The morning reveal opens right after the morning log is saved, once the sheet has closed.
  const dawnDue = !!settings && !!days && !active && !route.params.get('sheet') && revealDue({ day, logDay: today, calendarDay: dayKey(new Date()), momentsOn: prefOn(settings.prefs, 'moments') });
  useEffect(() => {
    if (dawnDue) go('/dawn');
  }, [dawnDue]);

  if (!settings || !days || !entries || !ringDay || !sessions || !sets || active === undefined || !monthEntries || !measurements || !body || lastCheckIn === undefined) {
    return <LookPage>{null}</LookPage>;
  }

  const { totals, targets } = ringDay;
  const r = ringDay.rings;
  const goal = stepsGoal(targets, totals.eased);
  const sleepMin = day?.sleep ? sleepMinutes(day.sleep.asleep, day.sleep.woke) : undefined;
  const value: Record<Reading, string | undefined> = {
    kcal: entries.length ? fmtInt(totals.kcal) : undefined,
    protein: entries.length ? String(Math.round(totals.protein)) : undefined,
    steps: day?.steps !== undefined ? fmtInt(totals.steps) : undefined,
    sleep: sleepMin !== undefined ? fmtDuration(sleepMin).replace(/ ([hm])/g, '$1') : undefined,
  };
  const unit: Record<Reading, string> = { kcal: 'kcal', protein: 'g', steps: '', sleep: '' };
  const aim: Record<Reading, string> = {
    kcal: `${fmtInt(targets.kcalMin)}–${fmtInt(targets.kcalMax)}`,
    protein: `${targets.proteinG} g`,
    steps: `${fmtInt(goal)}${totals.eased ? ', eased' : ''}`,
    sleep: fmtDuration(targets.sleepMin),
  };
  const read = TURN[turn];
  const stepsLeft = Math.max(0, goal - totals.steps);

  const up = nextUp(settings, sessions, sets, days, false, 'home', body);
  const trainedToday = doneSessions(sessions).filter((s) => s.date === today);
  const nameOf = (id: string) => (settings.plan && findSession(settings.plan, id)?.name) || 'Session';
  const flag = recentFlag(settings.plan, sessions, days, today);
  const recordsTonight = tonight(sessions, sets, today)?.records ?? [];
  const hour = logHour(nowMs);
  const morningNext = !day?.morning && hour < 17;

  // What is waiting, up to three, each one tap. The morning log is never here: Sleep opens it.
  const dose = nextDose(nowMs, doseSchedule(settings.checklist.filter((i) => i.med), today, settings, day), day?.ticks, day?.missed);
  const due: { key: string; name: string; when: string; go: () => void }[] = [];
  if (dose && dose.at - nowMs <= 2 * 3_600_000) due.push({ key: 'dose', name: dose.name, when: `at ${fmtTime(dose.at)}`, go: () => openSheet('checklist') });
  if (day?.morning && weighInToCome(day, settings.places ?? [])) due.push({ key: 'weigh', name: 'Weigh in', when: 'to come', go: () => openSheet('morning') });
  const waistDue = waistToCome({ today, measurements, morningDone: !!day?.morning, momentKind: r.perfect ? 'perfect' : 'day' });
  if (waistDue) due.push({ key: 'waist', name: 'Waist', when: 'due this week', go: () => openSheet('waist') });
  const SHORT: Record<string, [string, string]> = { year: ['Your year', 'ready'], story: ['Your week', 'ready'], checkin: ['Check-in', 'due'], bridge: ['Meals', 'to check'], backup: ['Backup', 'save now'], checkup: ['Data check', 'to look at'] };
  for (const d of dueItems({ today, settings, days, lastCheckIn: lastCheckIn ?? undefined, storySeenWeek: readStorySeen(), bridgeMeals: bridgeMeals?.length ?? 0 }))
    due.push({ key: d.id, name: SHORT[d.id][0], when: SHORT[d.id][1], go: () => go(d.path) });

  const repeat = async (m: Meal) => {
    const copies = sameAsYesterday(monthEntries, m, today, Date.now());
    if (!copies.length) return;
    const added = await addEntries(copies);
    toast({ text: `${MEAL_NAMES[m]}: same as yesterday`, sub: `${added.length} item${added.length === 1 ? '' : 's'} added`, action: { label: 'Undo', run: () => added.forEach((e) => void deleteEntry(e.id)) } });
  };
  const slots = checklistSlots(settings, today);
  const ticked = slots.filter((s) => day?.ticks?.[s.key] !== undefined).length;
  const toggle = (key: string, slot: string, on: boolean) => {
    const t = tickFor(today, slot, settings, day, on, Date.now());
    void setTick(today, key, on, t.at, t.recordedLate);
  };
  const here = settings.places?.length ? placeFor(day, settings, Date.now()) : undefined;
  const chip = chipFor(days, today);

  return (
    <LookPage flash={flash} aim={{ c: RING[read], d: '#7f8cff', at: [0.5, 0.72], power: 0.75 + 0.16 * r.closed }}>
      <PageTop title="Today" sub={[fmtDayShort(today), here?.name, chip.now ? chip.text : undefined].filter(Boolean).join(' · ')} end={<b className="lk-now">{fmtTime(nowMs)}</b>} />
      {due.length > 0 && (
        <section className="lk-due" aria-label="Due now">
          <h2><i aria-hidden="true" />{Math.min(3, due.length)} due now</h2>
          <div>{due.slice(0, 3).map((d) => <button key={d.key} type="button" onClick={d.go}><b>{d.name}</b><small>{d.when}</small></button>)}</div>
        </section>
      )}
      <div className="lk-banners"><OfficeUsual /><Banners inDue /></div>

      <div className="lk-read">
        <button type="button" aria-label="Previous reading" onClick={() => setTurn((turn + 3) % 4)}><Chevron back /></button>
        <button type="button" className="v" onClick={OPEN[read]} aria-label={`${NAME[read]} ${value[read] ?? 'not logged'}. Open`} style={{ '--c': RING[read] } as React.CSSProperties}>
          <span>{NAME[read]}</span>
          <b className={`big lit${value[read] ? '' : ' none'}`}>{value[read] ?? 'Not logged'}</b>
        </button>
        <button type="button" aria-label="Next reading" onClick={() => setTurn((turn + 1) % 4)}><Chevron /></button>
      </div>
      <div onPointerDown={konami.onPointerDown} onPointerUp={konami.onPointerUp} onPointerCancel={konami.onPointerCancel} onClickCapture={konami.onClickCapture} style={konami.style}>
        <Dial rings={ORDER.map((k) => ({ label: NAME[k], progress: k === 'steps' && day?.steps === undefined ? 0 : r[k].progress, closed: r[k].closed, colour: RING[k], text: value[k] ?? 'not logged' }))} />
      </div>
      <p className="lk-count"><b>{r.perfect ? 'All closed' : `${r.closed} of ${r.of} closed`}</b><small>{r.steps.closed ? 'Steps closed' : `${fmtInt(stepsLeft)} steps to go`}</small></p>
      <div className="lk-four">
        {ORDER.map((k) => (
          <button key={k} type="button" style={{ '--c': RING[k] } as React.CSSProperties} onClick={OPEN[k]}>
            <span className="lk-tl"><RingKey of={k} />{NAME[k]}</span>
            <b className={value[k] ? '' : 'none'}>{value[k] ?? 'Not logged'}{value[k] && unit[k] && <em> {unit[k]}</em>}</b>
            <small>{r[k].closed ? '✓ Closed' : `of ${aim[k]}`}</small>
          </button>
        ))}
      </div>
      <div className="lk-pair lk-pad">
        <button type="button" className="lk-btn" onClick={() => (morningNext ? openSheet('morning') : go('/close'))}>{morningNext ? 'Morning log' : day?.foodDone || day?.partial ? 'Day closed' : 'Close the day'}</button>
        <button type="button" className="lk-btn" onClick={() => openSheet('more')}>More logs{waistDue && <em className="lk-pip">1 due</em>}</button>
      </div>

      {slots.length > 0 && (
        <Field id="t-list" name="Checklist" hue={HUE.list} end={<small>{ticked} of {slots.length}</small>}>
          {slots.map((x) => {
            const on = day?.ticks?.[x.key] !== undefined;
            const name = slots.filter((y) => y.itemId === x.itemId).length > 1 ? `${x.name} · ${x.slot}` : x.name;
            return <Hold key={x.key} name={name} on={on} note={on ? `Done at ${fmtTime(day!.ticks![x.key])}` : undefined} onToggle={() => toggle(x.key, x.slot, !on)} />;
          })}
          <small className="lk-hint">Hold a line until it fills. Hold again to undo.</small>
        </Field>
      )}

      <Field name="Next" hue={HUE.next}>
        {trainedToday.length > 0 && <button type="button" className="lk-ln" onClick={() => go('/train')}><span>{nameOf(trainedToday[0].session)}<small>Done today</small></span><Chevron /></button>}
        {day?.restDay && !trainedToday.length && <button type="button" className="lk-ln" onClick={() => go('/train')}><span>Rest day<small>No workout is expected</small></span><Chevron /></button>}
        {!day?.restDay && up && !trainedToday.length && <button type="button" className="lk-ln" onClick={() => go('/train')}><span>{nameOf(up.sessionId)}<small>{flag ? plainFlagLine(flag.flag.group, swapSentence(settings.plan, flag.flag.swap)) : 'Next on your plan'}</small></span><Chevron /></button>}
        {!day?.restDay && !up && !trainedToday.length && <button type="button" className="lk-ln" onClick={() => go('/train')}><span>Train<small>Pick a workout</small></span><Chevron /></button>}
        {recordsTonight.length > 0 && <RecordsStrip rows={recordGains(recordsTonight, sets)} onFinale={() => { const tn = tonight(sessions, sets, today); if (tn) go('/session/replay', { id: tn.session.id }); }} />}
      </Field>

      <Suspense fallback={null}><MatchToday now={nowMs} closed={r.closed} /></Suspense>

      <Field name="Meals" hue={HUE.meal} end={<b className="lk-meals-total">{entries.length ? `${fmtInt(totals.kcal)} kcal` : 'Not logged'}</b>}>
        {MEALS.map((m) => {
          const of = entries.filter((e) => e.meal === m);
          return (
            <div key={m} className="lk-meal">
              <div><h3>{MEAL_NAMES[m]}</h3><b className={of.length ? undefined : 'none'}>{of.length ? `${fmtInt(of.reduce((n, e) => n + e.kcal, 0))} kcal · ${Math.round(of.reduce((n, e) => n + e.protein, 0))} g` : 'Not logged'}</b></div>
              {of.length ? (
                <button type="button" className="lk-ln" onClick={() => go('/food', { meal: m })}><span>{of.map((e) => e.name).join(', ')}</span><Chevron /></button>
              ) : (
                <div className="lk-acts">
                  <button type="button" className="lk-btn" aria-label={`Add to ${MEAL_NAMES[m]}`} onClick={() => go('/food', { meal: m })}>Add</button>
                  {sameAsYesterday(monthEntries, m, today, 0).length > 0 && <button type="button" className="lk-btn" onClick={() => void repeat(m)}>Same as yesterday</button>}
                </div>
              )}
            </div>
          );
        })}
      </Field>

      <Suspense fallback={null}><MatchToday now={nowMs} part="shape" /></Suspense>
      <SeasonStrip settings={settings} today={today} />
      <OnThisDayCard />
    </LookPage>
  );
}

/** A tiny copy of the four rings, with this tile's own ring lit and thicker. */
function RingKey({ of }: { of: Reading }) {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
      {ORDER.map((k, i) => <circle key={k} cx="13" cy="13" r={11.5 - i * 3} stroke={k === of ? RING[k] : '#ffffff45'} strokeWidth={k === of ? 2.8 : 1.2} />)}
    </svg>
  );
}

function Chevron({ back }: { back?: boolean }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
