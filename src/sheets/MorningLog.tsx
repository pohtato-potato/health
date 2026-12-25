import { useState } from 'react';
import { addDays } from '../domain/dates';
import { fmtDayLong, fmtInt, fmtTime } from '../domain/format';
import { homePlace } from '../domain/places';
import type { Day, Measurement, MuscleId, SetEntry, Settings, TrainingSession } from '../domain/types';
import { saveMorningLog, saveWaistReading, setTick } from '../db/actions';
import { alsoThisMorning, isMorningSlot } from '../domain/morningLog';
import { waistDue } from '../domain/waistDue';
import { MorningWaist } from './MorningWaist';
import { useAllDays, useAllSets, useBody, useMeasurements, useSessions, useSettings } from '../db/hooks';
import { bodyTileWords } from '../domain/bodyLog';
import { weightTrend } from '../domain/streaks';
import { BodyChart } from '../ui/BodyChart';
import { DateChip, useLogDate } from '../ui/DateChip';
import { closeSheet } from '../router';
import { IntField } from '../ui/controls';
import { Dial } from '../ui/Dial';
import { NightDial } from '../ui/NightDial';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toasts';
import { checklistSlots, morningQuestions, nextUp, swapSentence } from '../state/derived';
import { findSession } from '../domain/plan';
import { isEased, placeFor, placeOptions } from '../domain/places';
import { sleepMinutes, stepsGoal } from '../domain/rings';
import { targetsFor } from '../state/derived';
import { Icon } from '../ui/Icon';
import { MorningLogged, morningParts } from '../ui/MorningLogged';
import { ensurePlace, setOfficeDay } from '../db/actions';
import { isOfficeDay } from '../domain/officeUsual';
import { CaughtWindow, clockOf } from '../screens/Pledge';
import { PlaceIcon } from '../ui/PlaceIcon';
import { StatusRow } from '../ui/StatusRow';
import { undoEdit } from '../db/edits';
import '../styles/food.css';
import '../look/morning.css';

export function MorningLog() {
  const settings = useSettings();
  const [date, setDate] = useLogDate();
  const days = useAllDays();
  const sessions = useSessions();
  const sets = useAllSets();
  const measurements = useMeasurements();
  if (!settings || !days || !sessions || !sets || !measurements) return <Sheet title="Morning" page={DAWN_AIM}>{null}</Sheet>;
  return <MorningForm key={date} settings={settings} today={date} onDate={setDate} days={days} sessions={sessions} sets={sets} measurements={measurements} questions={morningQuestions(settings.plan, sessions, sets, date)} />;
}

function MorningForm({ settings, today, onDate, days, measurements, questions, sessions, sets }: { settings: Settings; today: string; onDate: (d: string) => void; days: Day[]; measurements: Measurement[]; questions: ReturnType<typeof morningQuestions>; sessions: TrainingSession[]; sets: SetEntry[] }) {
  const toast = useToast();
  const day = days.find((d) => d.date === today);
  const yesterdayKey = addDays(today, -1);
  const yesterday = days.find((d) => d.date === yesterdayKey);
  const before = [...days].filter((d) => d.date < today).sort((a, b) => b.date.localeCompare(a.date));
  const lastWeight = before.find((d) => d.weightKg !== undefined)?.weightKg;
  const lastSleep = before.find((d) => d.sleep)?.sleep;
  // The waist is due on Monday and stays due until a reading is in for the week: the block shows until then.
  const showWaist = waistDue(today, measurements);
  const lastTucked = [...measurements].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at).find((m) => m.waistStanding !== undefined)?.waistStanding;
  const lastRelaxed = [...measurements].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at).find((m) => m.waistRelaxed !== undefined)?.waistRelaxed;
  const [waistTucked, setWaistTucked] = useState<number | undefined>();
  const [waistRelaxed, setWaistRelaxed] = useState<number | undefined>();
  const places = settings.places?.length ? settings.places : [homePlace(settings)];

  // Nothing is pre-filled from earlier days: an untouched field stays empty and is not saved.
  const [weight, setWeight] = useState<number | undefined>(day?.weightKg);
  const [asleep, setAsleep] = useState<number | undefined>(day?.sleep?.asleep);
  const [woke, setWoke] = useState<number | undefined>(day?.sleep?.woke);
  const [sleepTimesEdited, setSleepTimesEdited] = useState(false);
  const [carried, setCarried] = useState(day?.sleep?.carried ?? false);
  const [rested, setRested] = useState<number | undefined>(day?.sleep?.rested);
  const [stepsEdited, setStepsEdited] = useState(false);
  const [steps, setSteps] = useState<number | undefined>(yesterday?.steps);
  const [place, setPlace] = useState<string>(day?.place ?? before.find((d) => d.place)?.place ?? places[0].id);
  const energy = day?.energy;
  const stomach = day?.stomach;
  const sore: Partial<Record<MuscleId, 1 | 2 | 3>> = day?.soreness ?? {};
  const [answers, setAnswers] = useState<Record<string, boolean>>(() => Object.fromEntries(questions.map((q) => [q.id, day?.answers?.[q.id] ?? false])));
  const [saving, setSaving] = useState(false);
  const [noWeigh, setNoWeigh] = useState(false);
  const [restDay, setRestDay] = useState<boolean | undefined>();
  const resting = restDay ?? !!day?.restDay;
  const [watch, setWatch] = useState<Day['watch']>();
  const scores = watch ?? day?.watch ?? {};
  const score = (key: 'sleep' | 'readiness') => (v: number | undefined) => setWatch({ ...scores, [key]: v === undefined ? undefined : Math.min(100, v) });
  // The morning round of the checklist saves with the log (y-morning).
  const morningSlots = checklistSlots(settings, today).filter((s) => isMorningSlot(s.slot));
  const [ticks, setTicks] = useState<Record<string, boolean>>(() => Object.fromEntries(morningSlots.map((s) => [s.key, day?.ticks?.[s.key] !== undefined])));
  // Readiness's energy, stomach and soreness are retired from the form (R3 x-ready); answers already stored are kept.
  const [more, setMore] = useState(false);
  const [placeSet, setPlaceSet] = useState(day?.place !== undefined);
  const [asked, setAsked] = useState<Record<string, boolean>>(() => Object.fromEntries(questions.map((q) => [q.id, day?.answers?.[q.id] !== undefined])));
  const answer = (id: string, yes: boolean) => {
    setAnswers({ ...answers, [id]: yes });
    setAsked({ ...asked, [id]: true });
  };
  const o = placeOptions(settings);
  const officeDay = isOfficeDay(day, settings.places ?? []);
  const yPlace = placeFor(yesterday, settings);
  const stepGoal = stepsGoal(targetsFor(settings, yesterdayKey), isEased(yesterday, yPlace));
  const also = alsoThisMorning({
    place: placeSet,
    status: day?.status !== undefined || !!day?.morning,
    ...Object.fromEntries(questions.map((q) => [`q:${q.id}`, !!asked[q.id]])),
    ...(morningSlots.length ? { checklist: morningSlots.every((s) => ticks[s.key]) } : {}),
    ...(settings.prefs.confirmSteps ? { steps: steps !== undefined } : {}),
  });
  const body = useBody();
  const trendNow = weight !== undefined ? weightTrend([...before.filter((d) => d.weightKg !== undefined).map((d) => ({ date: d.date, kg: d.weightKg! })), { date: today, kg: weight }]).pop()?.trend : undefined;

  const sameAsYesterday = () => {
    if (!lastSleep) return;
    setAsleep(lastSleep.asleep);
    setWoke(lastSleep.woke);
    setCarried(true);
    setSleepTimesEdited(true);
  };
  const editAsleep = (m: number) => {
    setAsleep(m);
    setCarried(false);
    setSleepTimesEdited(true);
  };
  const editWoke = (m: number) => {
    setWoke(m);
    setCarried(false);
    setSleepTimesEdited(true);
  };
  const save = async () => {
    setSaving(true);
    const editId = await saveMorningLog(
      today,
      {
        weightKg: weight,
        sleep: asleep !== undefined && woke !== undefined ? { asleep, woke, rested, ...(carried ? { carried: true } : {}) } : undefined,
        sleepTimesEdited,
        yesterdaySteps: stepsEdited ? steps : undefined,
        place,
        energy,
        stomach,
        soreness: Object.keys(sore).length ? sore : undefined,
        answers,
        restDay,
        watch,
      },
      yesterdayKey,
    );
    if (showWaist) await saveWaistReading(today, { waistStanding: round1(waistTucked), waistRelaxed: round1(waistRelaxed) });
    for (const s of morningSlots) if ((day?.ticks?.[s.key] !== undefined) !== !!ticks[s.key]) await setTick(today, s.key, !!ticks[s.key]);
    closeSheet();
    const flagged = questions.filter((q) => answers[q.id]);
    if (flagged.length) {
      const f = flagged[0];
      toast({ kicker: `${f.group} flagged`, text: swapSentence(settings.plan, f.swap) ?? 'Noted.', sub: f.advice, ms: 7000 });
    } else {
      const sleepMin = asleep !== undefined && woke !== undefined ? sleepMinutes(asleep, woke) : undefined;
      const parts = morningParts({ sleepMin, rested: sleepMin !== undefined ? rested : undefined, weightKg: weight, place: [o.home, o.office, ...o.rest].find((p) => p.id === place)?.name });
      toast({
        text: day?.morning ? 'Morning updated' : 'Morning logged',
        sub: weight === undefined ? `${fmtTime(Date.now())} · the weigh-in can follow: tap “Weigh-in to come” on Today.` : fmtTime(Date.now()),
        body: <MorningLogged parts={parts} sleepMin={sleepMin} sleepTarget={targetsFor(settings, today).sleepMin} />,
        ms: 6500,
        action: { label: 'Undo', run: () => void undoEdit(editId) },
      });
    }
  };

  const pledged = yesterday?.pledge?.at;
  const up = nextUp(settings, sessions, sets, days, false, 'home', body);
  const planned = up && settings.plan ? findSession(settings.plan, up.sessionId)?.name : undefined;
  // The night ring compares with the middle of the nights before this one.
  const nights = before.slice(0, 28).flatMap((d) => (d.sleep ? [sleepMinutes(d.sleep.asleep, d.sleep.woke)] : [])).sort((x, y) => x - y);
  const usual = nights.length ? nights[nights.length >> 1] : undefined;
  const nightIn = asleep !== undefined && woke !== undefined;
  const nightRight = () => {
    if (nightIn) return;
    editAsleep(asleep ?? lastSleep?.asleep ?? 23 * 60);
    editWoke(woke ?? lastSleep?.woke ?? 7 * 60);
  };
  const stepsDone = stepsEdited || !!yesterday?.stepsFinal;
  const weightDone = weight !== undefined || noWeigh;
  const done = [nightIn, rested !== undefined, weightDone, stepsDone];
  const open = [rested === undefined && 'how you feel', !weightDone && 'weight', !stepsDone && 'yesterday’s steps'].filter(Boolean);
  const leftLine = open.length > 1 ? `${open.length} left, or save now` : open.length ? `Only ${open[0]} left` : 'Everything is in';
  const fortnight = [...before.filter((d) => d.date >= addDays(today, -14) && d.weightKg !== undefined)].reverse().map((d) => d.weightKg!);
  const kg = weight ?? lastWeight ?? 75;
  const bump = (by: number) => { setNoWeigh(false); setWeight(Math.round((kg + by) * 10) / 10); };
  const count = done.filter(Boolean).length;
  const pips = (
    <span className="mn-pips" role="img" aria-label={`${count} of 4 done`}>
      {done.map((on, i) => <i key={i} className={on ? 'on' : ''} />)}
    </span>
  );

  return (
    <Sheet title="Morning" sub={day?.bridgeSleep ? `${fmtDayLong(today)} · Sleep via Apple Health` : fmtDayLong(today)} page={DAWN_AIM} end={pips} className="mn-page">
      <div className="ml-sheet mn" style={{ '--p': count / 4 } as React.CSSProperties}>
        <div className="mn-sky" aria-hidden="true">
          {Array.from({ length: 26 }, (_, i) => <i key={i} style={{ left: `${(i * 61.8 + 7) % 100}%`, top: ((i * 37.3) % 420) + 10, '--d': `${(i % 7) * 0.7}s` } as React.CSSProperties} />)}
        </div>
        <DateChip value={today} onChange={onDate} />
        {/* Both ends take any time of day: a sleepless night can mean asleep at 7 am and awake at 2 pm. */}
        <NightDial asleep={asleep} woke={woke} hintAsleep={lastSleep?.asleep ?? 23 * 60} hintWoke={lastSleep?.woke ?? 7 * 60} usual={usual} onAsleep={editAsleep} onWoke={editWoke} />
        <div className="mn-two">
          <button type="button" className="mn-btn" aria-pressed={nightIn} onClick={nightRight}>{nightIn ? 'Night is in' : 'That’s right'}</button>
          <button type="button" className="mn-btn" aria-pressed={carried} disabled={!lastSleep} onClick={sameAsYesterday}>Same as yesterday</button>
        </div>
        {/* Out all night: the sleep starts in the morning and ends after noon, and still belongs to this day. */}
        <button type="button" className="mn-link" onClick={() => { editAsleep(330); editWoke(765); }}>Out late? Start from the morning</button>
        {typeof pledged === 'number' && <p className="mn-note">Pledged lights out at {clockOf(pledged)}</p>}

        <h2>How do you feel?</h2>
        <div className="mn-feel" role="radiogroup" aria-label="How you feel">
          <svg viewBox="0 0 390 190" aria-hidden="true">
            <path d={FEELINGS.map((_, i) => `${i ? 'L' : 'M'}${sunX(i)} ${sunY(i)}`).join('')} className="mn-path" />
            <defs>
              <radialGradient id="mn-glow"><stop offset="0" stopColor="#fff3d8" /><stop offset=".2" stopColor="#ffdca6" stopOpacity=".95" /><stop offset=".3" stopColor="#ffb866" stopOpacity=".5" /><stop offset=".6" stopColor="#ff9a4a" stopOpacity=".16" /><stop offset="1" stopColor="#ff9a4a" stopOpacity="0" /></radialGradient>
            </defs>
            {rested !== undefined && (
              <g className="mn-sun" style={{ transform: `translate(${sunX(rested - 1)}px, ${sunY(rested - 1)}px)` }}>
                <circle r="100" fill="url(#mn-glow)" />
                <circle r="20" fill="#fff6e2" />
              </g>
            )}
            <path d="M0 138q52-20 108-9t112-10 170 6V190H0Z" fill="#2a2145" />
          </svg>
          {FEELINGS.map((word, i) => (
            <button key={word} type="button" role="radio" aria-checked={rested === i + 1} onClick={() => setRested(rested === i + 1 ? undefined : i + 1)}>
              <i style={{ top: `${(sunY(i) / 190) * 100}%` }} />
              <span>{word}</span>
            </button>
          ))}
        </div>

        <div className="ml-weigh">
          <div className="mn-row">
            <h2>Weight</h2>
            <b className={`mn-kg tn${weight === undefined ? ' dim' : ''}`}>{noWeigh ? 'Not today' : <>{kg.toFixed(1)}<em> kg</em></>}</b>
          </div>
          {fortnight.length > 1 && <WeightLine values={fortnight} />}
          <Dial value={kg} step={0.1} min={35} max={200} major={10} onChange={(v) => { setNoWeigh(false); setWeight(v); }} label="Weight in kg" unit="kg" />
          <div className="mn-kb">
            <button type="button" className="mn-btn" aria-label="0.1 kg less" onClick={() => bump(-0.1)}>−</button>
            <button type="button" className="mn-btn" aria-pressed={weight !== undefined} onClick={() => bump(0)}>{weight === undefined ? 'Same as last time' : 'Weighed'}</button>
            <button type="button" className="mn-btn" aria-label="0.1 kg more" onClick={() => bump(0.1)}>+</button>
          </div>
          {day?.weightKg === undefined && (
            <button type="button" className="mn-link" aria-pressed={noWeigh} onClick={() => { setNoWeigh(!noWeigh); setWeight(undefined); }}>{noWeigh ? 'I did weigh in' : 'I didn’t weigh today'}</button>
          )}
          {trendNow !== undefined && weight !== undefined && <p className="mn-note" aria-live="polite">Trend {trendNow.toFixed(1)} kg. A single morning moves with water.</p>}
        </div>

        {showWaist && <MorningWaist tucked={waistTucked} relaxed={waistRelaxed} lastTucked={lastTucked} lastRelaxed={lastRelaxed} onTucked={setWaistTucked} onRelaxed={setWaistRelaxed} />}

        <h2>Yesterday’s steps</h2>
        <div className="mn-st">
          <IntField value={steps} onChange={(value) => { setSteps(value); setStepsEdited(true); }} placeholder="Steps" label="Yesterday's final steps" />
          <button type="button" className="mn-btn" aria-pressed={stepsDone} disabled={steps === undefined} onClick={() => setStepsEdited(true)}>{stepsDone ? 'Counted' : 'That’s right'}</button>
        </div>
        <p className="mn-note">
          {yesterday?.steps === undefined ? 'No count from yesterday.' : `${fmtInt(yesterday.steps)} when ${yesterday.stepsAt ? `you logged at ${fmtTime(yesterday.stepsAt)}` : 'the day ended'}.`} Goal {fmtInt(stepGoal)}.
        </p>

        <button type="button" role="switch" className="mn-sw" aria-checked={resting} onClick={() => setRestDay(!resting)}>
          <span>Rest day today<small>{resting ? 'No workout is expected' : planned ? `Your plan says ${planned}` : 'Off'}</small></span>
          <i aria-hidden="true" />
        </button>
        <details className="mn-watch">
          <summary>Scores from a watch</summary>
          <div className="mn-two">
            <label>Sleep score<IntField value={scores.sleep} onChange={score('sleep')} placeholder="0 to 100" /></label>
            <label>Readiness<IntField value={scores.readiness} onChange={score('readiness')} placeholder="0 to 100" /></label>
          </div>
        </details>

        <div className="mn-body">
          <button type="button" className="mn-link" aria-expanded={more} onClick={() => setMore(!more)}>Body: {bodyTileWords(body ?? [], today)}</button>
          {more && <BodyChart date={today} entries={body ?? []} />}
        </div>

        <section aria-labelledby="ml-also-h">
          <div className="mn-row">
            <h2 id="ml-also-h">Also this morning</h2>
            <span className="ml-alsochip tn">{also.done} of {also.of}</span>
          </div>

          <span className="ml-lb">Where today</span>
          <div className="ml-places">
            {[o.home, o.office, ...o.rest].map((p) => {
              const on = place === p.id && !('virtual' in p && p.virtual);
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`ml-pl k-${p.kind}${on ? ' on' : ''}`}
                  aria-pressed={on}
                  onClick={async () => {
                    setPlace('virtual' in p && p.virtual ? await ensurePlace(p.kind as 'home' | 'office') : p.id);
                    setPlaceSet(true);
                  }}
                >
                  <PlaceIcon place={p} size={18} /> {p.name}
                </button>
              );
            })}
          </div>
          {/* Office days are away games (matchday §5): mark one by hand, or let the place do it. */}
          <button type="button" className={`chip sm ml-away${officeDay ? ' on' : ''}`} aria-pressed={officeDay} onClick={() => void setOfficeDay(today, !officeDay)}>
            Office day: an away game
          </button>

          <span className="ml-lb">How are you</span>
          <StatusRow today={today} current={day?.status} fine />

          {questions.map((q) => (
            <div key={q.id} className="ml-q">
              <span className="ml-lb">{q.question ?? q.label}</span>
              {q.hint && <span className="k-q">{q.hint}</span>}
              <div className="ml-yn" role="radiogroup" aria-label={q.question ?? q.label}>
                <button type="button" role="radio" aria-checked={!answers[q.id]} className={`chip sm${!answers[q.id] ? ' on' : ''}`} onClick={() => answer(q.id, false)}>
                  No
                </button>
                <button type="button" role="radio" aria-checked={!!answers[q.id]} className={`chip sm${answers[q.id] ? ' on' : ''}`} onClick={() => answer(q.id, true)}>
                  Yes
                </button>
              </div>
            </div>
          ))}

          {morningSlots.length > 0 && (
            <>
              <span className="ml-lb">Morning checklist</span>
              <div className="ml-ticks">
                {morningSlots.map((s) => (
                  <button key={s.key} type="button" role="switch" aria-checked={!!ticks[s.key]} className={`chip sm ml-tick${ticks[s.key] ? ' on' : ''}`} onClick={() => setTicks({ ...ticks, [s.key]: !ticks[s.key] })}>
                    {ticks[s.key] && <Icon name="check" size={16} stroke={2.4} />}
                    {s.name}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="ml-window">
            <CaughtWindow date={today} days={days} />
          </div>
        </section>

        <div className="mn-foot">
          <p aria-live="polite">{leftLine}</p>
          <button type="button" className="mn-btn main" onClick={save} disabled={saving}>
            Save the morning
          </button>
        </div>
      </div>
    </Sheet>
  );
}

const sunX = (i: number) => 39 + i * 78;
const sunY = (i: number) => 118 - i * 21;

/** The last fortnight's weigh-ins running into today, so a slip of the finger is easy to see. */
function WeightLine({ values }: { values: number[] }) {
  const lo = Math.min(...values), hi = Math.max(...values);
  const at = values.map((v, i) => [18 + (i * 318) / (values.length - 1), 12 + ((hi - v) / (hi - lo || 1)) * 44]);
  return (
    <svg className="mn-hist" viewBox="0 0 354 68" role="img" aria-label={`Your weigh-ins from the last two weeks, from ${values[0]} to ${values[values.length - 1]} kg`}>
      <polyline points={at.map((p) => p.join()).join(' ')} />
      {at.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === at.length - 1 ? 5.5 : 3} />)}
    </svg>
  );
}

/** How rested, in words: stored as the 1 to 5 the app already keeps. */
const FEELINGS = ['Worn out', 'Tired', 'All right', 'Good', 'Fresh'];
const DAWN_AIM = { c: '#ffb066', d: '#c9bfff', at: [0.5, 0.45] as [number, number] };
const round1 = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 10) / 10);
