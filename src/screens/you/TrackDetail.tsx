/** Under One track's chart: the forecast, waist-to-height goal and weight insights, and the longer steps and sleep detail. */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { db } from '../../db/db';
import { saveForecast } from '../../db/forecasts';
import { useSeasonStart } from '../../db/hooks';
import { benchmarkOn, benchmarkProgress, whtr, whtrWaists, WHTR_GOALS } from '../../domain/benchmark';
import { addDays, dayRange, daysBetween, type DayKey } from '../../domain/dates';
import { recordLine, trackRecord } from '../../domain/forecastStore';
import { fmtClock, fmtDayMonth, fmtDayMonthFrom, fmtDuration, fmtInt } from '../../domain/format';
import { bedtimeFor, raceLastWeek, sleepChartSpan, sleepPayoff, sleepTick, sleepWindows, tshirtVsLast, weekdayPattern, WEEKDAYS, WEEKDAY_NAMES, type Night } from '../../domain/insights';
import { keptPledgeNight, pledgeFor } from '../../domain/pledge';
import { sleepMinutes } from '../../domain/rings';
import { placeFor } from '../../domain/places';
import { sri, usualWake as placeWake } from '../../domain/sleepRegularity';
import { usualWake } from '../../domain/wake';
import { weightTrend } from '../../domain/streaks';
import { habitStrength, shapeCone, sleepBalance, socialJetLag, sortedDays, strengthByExercise } from '../../domain/trackRules';
import { bedDrift, eveningTopUps, placeSplit, recompVerdict } from '../../domain/trackStats';
import { Field, HUE } from '../../look/Page';
import { stepTallyFor, targetsFor } from '../../state/derived';
import { WeightInsights } from '../MaintenanceCards';
import type { useYou } from './data';
import { Bars, INK, Line, Ln } from './kit';

type You = NonNullable<ReturnType<typeof useYou>>;

const P = ({ children }: { children: React.ReactNode }) => <p className="yo-p">{children}</p>;

/* ── Weight and waist ─────────────────────────────────────────────── */

const VERDICT = {
  recomposition: 'Weight is flat while your waist shrinks and lifts climb. That is recomposition, not a plateau.',
  losing: 'Weight and waist are both coming down.',
  gaining: 'Weight and waist are both creeping up. Worth a look at the food page.',
  steady: 'Holding steady: weight and waist both flat over the last four weeks.',
};

/** Where weight is heading if the last four weeks carry on. */
function Forecast({ trend, today }: { trend: { date: DayKey; trend: number }[]; today: DayKey }) {
  const cone = shapeCone(trend, today);
  if (!cone) return <><h3>Four weeks on</h3><P>The forecast needs at least 5 weigh-ins in four weeks.</P></>;
  const all = [...cone.series, cone.low, cone.high];
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const y = (n: number) => 10 + (1 - (n - lo) / (hi - lo || 1)) * 110;
  const X = 160;
  const line = cone.series.map((s, i) => `${(i / Math.max(1, cone.series.length - 1)) * X},${y(s)}`).join(' ');
  return (
    <>
      <h3>Four weeks on</h3>
      <svg className="yo-chart" viewBox="0 0 354 130" role="img" aria-label={`Weight in four weeks, about ${cone.mid.toFixed(1)} kg`}>
        <polygon points={`${X},${y(cone.now)} 354,${y(cone.high)} 354,${y(cone.low)}`} fill={INK.weight} fillOpacity=".3" />
        <polyline points={line} fill="none" stroke={INK.weight} strokeWidth="3" strokeLinecap="round" />
        <path d={`M${X} ${y(cone.now)}L354 ${y(cone.mid)}`} stroke={INK.weight} strokeDasharray="6 6" strokeWidth="2.5" />
      </svg>
      <P>If the last four weeks carry on: about {cone.mid.toFixed(1)} kg, somewhere from {cone.low.toFixed(1)} to {cone.high.toFixed(1)}.</P>
    </>
  );
}

/** Waist divided by height: the main body goal, with the date the trend reaches it. */
function Benchmark({ you, heightCm }: { you: You; heightCm: number }) {
  const { today, measurements, settings } = you;
  const b = benchmarkProgress(measurements, heightCm, today);
  const record = useLiveQuery(async () => trackRecord(await db.forecasts.toArray(), 'whtr'), []);
  // Each day's view of where the ratio will be in four weeks is kept, to be checked later.
  const in4 = b?.slope !== undefined ? b.current + b.slope * 28 : undefined;
  useEffect(() => {
    if (in4 !== undefined) void saveForecast({ kind: 'whtr', targetDate: addDays(today, 28), low: Math.round((in4 - 0.006) * 1000) / 1000, high: Math.round((in4 + 0.006) * 1000) / 1000 }, today);
  }, [in4, today]);
  if (!b) return null;
  const goalDay = settings.goalDate && settings.goalDate > today ? settings.goalDate : undefined;
  const pts = whtrWaists(measurements).filter((m) => m.date <= today).map((m) => ({ date: m.date, r: whtr(m.waist, heightCm) }));
  const end = goalDay ?? addDays(today, 28);
  const cone = Array.from({ length: 13 }, (_, i) => addDays(today, Math.round((daysBetween(today, end) * i) / 12))).flatMap((d) => { const f = benchmarkOn(b, today, d); return f ? [{ d, f }] : []; });
  const values = [...pts.map((p) => p.r), ...cone.flatMap((c) => c.f.range), WHTR_GOALS[0], b.goal];
  const lo = Math.min(...values) - 0.01, hi = Math.max(...values) + 0.01;
  const span = Math.max(1, daysBetween(pts[0]?.date ?? today, end));
  const x = (d: DayKey) => 8 + (daysBetween(pts[0].date, d) / span) * 338;
  const y = (r: number) => 8 + ((hi - r) / (hi - lo)) * 110;
  const at = goalDay ? benchmarkOn(b, today, goalDay) : undefined;
  const pct = Math.min(1, Math.max(0, (0.6 - b.current) / (0.6 - b.goal)));
  return (
    <>
      <h3>Waist against height</h3>
      <b className="big lit" style={{ fontSize: 48 }}>{b.current.toFixed(3)}</b>
      <P>The goal is {b.goal.toFixed(2)}.</P>
      {pts.length > 1 && (
        <svg className="yo-chart" viewBox="0 0 354 142" role="img" aria-label={`Waist to height from ${pts[0].r.toFixed(3)} to ${b.current.toFixed(3)}`}>
          {WHTR_GOALS.filter((g) => g > lo && g < hi).map((g) => (
            <g key={g}>
              <path d={`M0 ${y(g)}H354`} stroke={INK.steps} strokeOpacity=".6" strokeDasharray="4 5" />
              <text x="352" y={y(g) - 4} textAnchor="end" fontSize="16" fill={INK.steps}>{g.toFixed(2)}</text>
            </g>
          ))}
          {cone.length > 1 && <path d={`M${cone.map((c) => `${x(c.d)} ${y(c.f.range[1])}`).join(' L')} L${[...cone].reverse().map((c) => `${x(c.d)} ${y(c.f.range[0])}`).join(' L')} Z`} fill={INK.waist} opacity=".22" />}
          {cone.length > 1 && <path d={`M${cone.map((c) => `${x(c.d)} ${y(c.f.value)}`).join(' L')}`} fill="none" stroke={INK.waist} strokeWidth="2" strokeDasharray="6 5" />}
          <path d={`M${pts.map((p) => `${x(p.date)} ${y(p.r)}`).join(' L')}`} fill="none" stroke={INK.waist} strokeWidth="2.5" />
          {pts.map((p) => <circle key={p.date} cx={x(p.date)} cy={y(p.r)} r="4" fill="#fff" />)}
          <text x={Math.max(24, x(today))} y="139" textAnchor="middle" fontSize="16" fill="#cfdbe6">today</text>
        </svg>
      )}
      <div className="yo-meter" role="img" aria-label={`${Math.round(pct * 100)}% of the way from 0.6 to ${b.goal}`}><i style={{ width: `${pct * 100}%` }} /></div>
      <P>{b.current < b.goal ? 'Under the goal. Weight is context; this is the number that matters.' : b.projected ? `At this rate, under ${b.goal} around ${fmtDayMonthFrom(b.projected, today)}.` : 'A date appears once three waist readings show a trend.'}</P>
      {at && <P>On your goal day: {at.range[0].toFixed(2)} to {at.range[1].toFixed(2)}.</P>}
      {record && recordLine(record) && <P>{recordLine(record)}.</P>}
    </>
  );
}

function BodyDetail({ you, kind }: { you: You; kind: 'weight' | 'waist' }) {
  const { today, settings, days, measurements, entries, sets } = you;
  const checkins = useLiveQuery(() => db.checkins.toArray(), []) ?? [];
  const trend = weightTrend(days.filter((d) => d.weightKg !== undefined).map((d) => ({ date: d.date, kg: d.weightKg! })));
  const waist = measurements.filter((m) => m.waistStanding !== undefined);
  const monthAgo = addDays(today, -28);
  const kgNow = trend[trend.length - 1];
  const kgThen = [...trend].reverse().find((p) => p.date <= monthAgo);
  const waistNow = waist[waist.length - 1];
  const waistThen = [...waist].reverse().find((m) => m.date <= monthAgo);
  const lifts = strengthByExercise(sets, today).flatMap((r) => (r.pct === undefined ? [] : [r.pct]));
  const verdict = recompVerdict({
    weightKg: kgNow && kgThen ? kgNow.trend - kgThen.trend : undefined,
    waistIn: waistNow && waistThen && waistThen !== waistNow ? waistNow.waistStanding! - waistThen.waistStanding! : undefined,
    strengthPct: lifts.length ? lifts.reduce((a, b) => a + b, 0) / lifts.length : undefined,
  });
  const tee = tshirtVsLast(checkins);
  return (
    <>
      {kind === 'weight' && (
        <Field name="Where it is heading" hue={HUE.prog}>
          {verdict && <h3>{VERDICT[verdict]}</h3>}
          <Forecast trend={trend} today={today} />
        </Field>
      )}
      {kind === 'weight' && (
        <Field name="Weight insights" hue={HUE.back}>
          <div className="yo-cards"><WeightInsights settings={settings} days={days} entries={entries} measurements={measurements} today={today} /></div>
        </Field>
      )}
      {!!settings.heightCm && benchmarkProgress(measurements, settings.heightCm, today) && (
        <Field name="The benchmark" hue={HUE.next}>
          <Benchmark you={you} heightCm={settings.heightCm} />
        </Field>
      )}
      {kind === 'waist' && tee && (
        <Field name="The T-shirt test" hue={HUE.night}>
          {(['shoulders', 'arms', 'stomach'] as const).map((k) => {
            const ch = tee.change?.[k] ?? 0;
            return <Ln key={k} name={k[0].toUpperCase() + k.slice(1)} value={`${tee.latest[k]}${ch ? (ch > 0 ? ', up' : ', down') : ''}`} />;
          })}
          <P>Rated at each check-in, in the same T-shirt.{tee.since ? ` Compared with ${fmtDayMonth(tee.since)}.` : ''}</P>
        </Field>
      )}
    </>
  );
}

/* ── Steps ────────────────────────────────────────────────────────── */

function StepsDetail({ you, range }: { you: You; range: DayKey[] }) {
  const { today, settings, days } = you;
  const seasonStart = useSeasonStart() ?? undefined;
  const steps = new Map(days.filter((d) => d.steps !== undefined).map((d) => [d.date, d.steps!]));
  if (!steps.size) return null;
  const goal = targetsFor(settings, today).steps;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const logged = range.filter((d) => steps.has(d));
  const split = placeSplit(logged, (d) => steps.get(d), (d) => placeFor(byDate.get(d), settings).kind);
  const tops = eveningTopUps(range.flatMap((d) => byDate.get(d) ?? []), goal);
  const tally = stepTallyFor(settings, days, today, seasonStart);
  const race = raceLastWeek(steps, today);
  const pattern = weekdayPattern(steps, today);
  const sorted = sortedDays(days, today);
  const habit = habitStrength(dayRange(addDays(today, -89), today).map((d) => (steps.get(d) ?? 0) >= goal));
  const strength = habit[habit.length - 1];
  const max = Math.max(...pattern.avg.map((v) => v ?? 0), goal);
  const top = Math.max(1, ...race.now, ...race.last);
  const rx = (i: number) => 14 + (i / 6) * 326;
  const ry = (v: number) => 96 - (v / top) * 86;
  const path = (xs: number[]) => xs.map((v, i) => `${i ? 'L' : 'M'}${rx(i)} ${ry(v)}`).join(' ');
  return (
    <>
      <Field name="Goal days" hue={HUE.meal}>
        <Ln name="Last 28 days" value={tally.last28} />
        <Ln name={seasonStart ? 'This season' : 'So far'} value={tally.season} />
        <Ln name="Record, any 28 days" value={tally.best28} />
        {split.diff !== undefined && Math.abs(split.diff) >= 300 && <P>Office days: {fmtInt(Math.abs(split.diff))} {split.diff < 0 ? 'fewer' : 'more'} than home.</P>}
        {tops.tried > 0 && <P>Evening top-ups reached the goal {tops.reached} of {tops.tried} times.</P>}
      </Field>
      {(race.last[6] > 0 || race.now[race.day] > 0) && (
        <Field name="Race your past self" hue={HUE.prog}>
          <svg className="yo-chart" viewBox="0 0 354 122" role="img" aria-label="Steps this week against last week">
            <path d={path(race.last)} fill="none" stroke="#cfdbe6" strokeWidth="2" strokeDasharray="5 5" />
            {race.now.length > 1 && <path d={path(race.now)} fill="none" stroke={INK.steps} strokeWidth="4" strokeLinecap="round" />}
            {race.now.length > 0 && <circle cx={rx(race.now.length - 1)} cy={ry(race.now[race.now.length - 1])} r="6" fill="#fff" />}
            {WEEKDAYS.map((w, i) => <text key={w} x={rx(i)} y="119" textAnchor="middle" fontSize="16" fill="#cfdbe6">{w.slice(0, 1)}</text>)}
          </svg>
          <P>{race.ahead === undefined ? `A new week. Last week's total to beat: ${fmtInt(race.last[6])} steps.` : race.ahead >= 0 ? `${fmtInt(race.ahead)} steps ahead of last week at this point.` : `${fmtInt(-race.ahead)} steps behind last week, as of yesterday. Today can close it.`} Solid is this week, dashed is last week.</P>
        </Field>
      )}
      {pattern.avg.some((v) => v !== null) && (
        <Field name="Your week, by day" hue={HUE.night}>
          {pattern.avg.map((v, i) => (
            <div key={i} className="yo-day">
              <span>{WEEKDAYS[i]}</span>
              <i style={{ width: `${v === null ? 0 : (v / max) * 100}%` }} />
              <b>{v === null ? 'Not logged' : fmtInt(v)}</b>
            </div>
          ))}
          <P>Over the last 8 weeks.{pattern.low !== undefined && pattern.high !== undefined ? ` ${WEEKDAY_NAMES[pattern.high]} are your busiest, ${WEEKDAY_NAMES[pattern.low]} the quietest.` : ''}</P>
        </Field>
      )}
      {sorted.length > 0 && (
        <Field name="Sorted days" hue={HUE.back}>
          <Bars values={sorted} h={90} colour={INK.steps} label="The last 28 logged days, lowest to highest" floor={goal} />
          <P>Your {sorted.length} logged days of the last 28, lowest to highest. {sorted.filter((s) => s >= goal).length} reached your goal, the dashed line. Lowest {fmtInt(sorted[0])}, highest {fmtInt(sorted[sorted.length - 1])}.</P>
        </Field>
      )}
      {!!strength && (
        <Field name="Habit strength" hue={HUE.next}>
          <Line values={habit} h={80} colour={INK.steps} label="Habit strength over 90 days" span={100} />
          <P>{strength} of 100. Each day you reach your goal pulls it up, and each day you miss pulls it down a little. It does not reset.</P>
        </Field>
      )}
    </>
  );
}

/* ── Sleep ────────────────────────────────────────────────────────── */

/** Each night as a band from asleep to awake. A night not logged is a dashed outline. */
function Nights({ dates, nights, bed, wake }: { dates: DayKey[]; nights: (Night | null)[]; bed?: number; wake?: number }) {
  const { start, end, ticks } = sleepChartSpan(nights);
  const row = 18, left = 30, H = dates.length * row + 22;
  const x = (m: number) => left + ((Math.min(Math.max(m, start), end) - start) / (end - start)) * (354 - left - 4);
  return (
    <svg className="yo-chart" viewBox={`0 0 354 ${H}`} role="img" aria-label="When you slept, night by night">
      {wake !== undefined && <rect x={x(wake) - 3} y="0" width="6" height={H - 18} fill={INK.gold} opacity=".35" />}
      {ticks.map((m) => <g key={m}><path d={`M${x(m)} 0V${H - 18}`} stroke="#ffffff26" /><text x={x(m)} y={H - 2} textAnchor="middle" fontSize="16" fill="#cfdbe6">{sleepTick(m, true)}</text></g>)}
      {bed !== undefined && <path d={`M${x(bed > 720 ? bed - 1440 : bed)} 0V${H - 18}`} stroke="#fffdf2" strokeWidth="2" strokeDasharray="4 4" />}
      {dates.map((d, i) => {
        const n = nights[i];
        return (
          <g key={d}>
            <text x="0" y={i * row + 14} fontSize="16" fill="#cfdbe6">{Number(d.slice(8))}</text>
            {n
              ? <rect x={x(n.from)} y={i * row + 2} width={Math.max(2, x(n.to) - x(n.from))} height={row - 4} rx="4" fill={INK.sleep} />
              : <rect x={x(-30)} y={i * row + 2} width={x(420) - x(-30)} height={row - 4} rx="4" fill="none" stroke="#7b8c99" strokeDasharray="3 3" />}
          </g>
        );
      })}
    </svg>
  );
}

function SleepDetail({ you }: { you: You }) {
  const { today, settings, days } = you;
  if (!days.some((d) => d.sleep)) return null;
  const target = targetsFor(settings, today).sleepMin;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const dates = dayRange(addDays(today, -13), today);
  const nights = sleepWindows(days, dates);
  const wake = usualWake(days, today);
  const office = settings.places?.find((p) => p.kind === 'office');
  const officeWake = office ? placeWake(days, office.id, today) : undefined;
  const bed = wake !== undefined ? bedtimeFor(wake, target) : undefined;
  const month = days.filter((d) => d.date >= addDays(today, -29) && d.date <= today);
  const week = (end: DayKey) => sri(days.filter((d) => d.date <= end && d.date > addDays(end, -7)));
  const regNow = week(today), regThen = week(addDays(today, -7));
  const drift = bedDrift(month, (d) => placeFor(byDate.get(d), settings).kind === 'office');
  const short = sleepBalance(days, today, target);
  const lag = socialJetLag(days.filter((d) => d.date >= addDays(today, -27) && d.date <= today));
  const thisWeek = days.some((d) => d.sleep && d.date >= addDays(today, -6) && d.date <= today);
  const payoff = sleepPayoff(days, target, today);
  const logged = nights.filter((n): n is Night => !!n);
  const avgFrom = logged.length ? Math.round(logged.reduce((n, x) => n + x.from, 0) / logged.length) : undefined;
  const pledges = dates.map((d) => pledgeFor(byDate, d)).filter((p): p is number => p !== undefined);
  const pledge = pledges[pledges.length - 1];
  const madeAny = dates.some((d) => byDate.get(addDays(d, -1))?.pledge);
  const caught = dates.map((d) => byDate.get(d)?.caughtWindow);
  const rested = dates.map((d) => byDate.get(d)?.sleep?.rested).filter((r): r is number => r !== undefined);
  const mins = (d: DayKey) => { const s = byDate.get(d)?.sleep; return s ? sleepMinutes(s.asleep, s.woke) : undefined; };
  return (
    <>
      <Field name="Your nights" hue={HUE.night}>
        {bed !== undefined && wake !== undefined && <><h3>Tonight: asleep by {fmtClock(bed)}</h3><P>You usually wake at {fmtClock(wake)}, and your target is {fmtDuration(target)}.</P></>}
        <Ln name="Sleep balance, this week" value={!thisWeek ? 'Not logged' : short ? `${fmtDuration(short)} behind` : 'On target'} />
        {lag !== undefined && <Ln name="Weekend drift" value={lag ? fmtDuration(lag) : 'None'} />}
        {regNow !== undefined && <Ln name="Regularity" sub="How alike your sleep and wake times are" value={`${regNow}${regThen !== undefined && regThen !== regNow ? (regNow > regThen ? ', up' : ', down') : ''}`} />}
        {drift !== undefined && Math.abs(drift) >= 15 && <P>Office nights: asleep {fmtDuration(Math.abs(drift))} {drift > 0 ? 'later' : 'earlier'} on average.</P>}
        {payoff && payoff.steps.good > payoff.steps.short && <P>From your own {payoff.nights.good + payoff.nights.short} nights: about {fmtInt(payoff.steps.good - payoff.steps.short)} more steps the day after a full {fmtDuration(target)}.</P>}
      </Field>
      {logged.length > 0 && (
        <Field name="When you slept" hue={HUE.prog}>
          <Nights dates={dates} nights={nights} bed={bed} wake={officeWake} />
          <P>The last 14 nights. Dashed boxes are not logged.{officeWake !== undefined ? ' The gold line is your office wake-up.' : ''}{avgFrom !== undefined ? ` You fall asleep around ${fmtClock((avgFrom + 1440) % 1440)}.` : ''}</P>
          {dates.filter((d) => mins(d) !== undefined).slice(-3).reverse().map((d) => <Ln key={d} name={fmtDayMonth(d)} value={fmtDuration(mins(d)!)} />)}
        </Field>
      )}
      {(madeAny || caught.some((c) => c !== undefined) || rested.length > 0) && (
        <Field name="The counts" hue={HUE.back}>
          {madeAny && <Ln name="Pledge kept" sub={pledge === undefined ? undefined : `Lights out by ${fmtClock(pledge)}`} value={`${dates.filter((d) => keptPledgeNight(byDate, d)).length} of ${dates.length}`} />}
          {caught.some((c) => c !== undefined) && <Ln name="Sleepy window caught" value={`${caught.filter((c) => c === true).length} of ${caught.filter((c) => c !== undefined).length}`} />}
          {rested.length > 0 && <Ln name="Rested, on waking" value={`${(rested.reduce((a, b) => a + b, 0) / rested.length).toFixed(1)} of 5`} />}
        </Field>
      )}
    </>
  );
}

export function TrackDetail({ you, k, range }: { you: You; k: string; range: DayKey[] }) {
  if (k === 'weight' || k === 'waist') return <BodyDetail you={you} kind={k} />;
  if (k === 'steps') return <StepsDetail you={you} range={range} />;
  if (k === 'sleep') return <SleepDetail you={you} />;
  return null;
}
