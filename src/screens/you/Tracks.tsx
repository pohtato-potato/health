/** Tracks and worth knowing, and one track: six measures, each with its chart, highest and lowest. */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { bump } from '../../db/actions';
import { db } from '../../db/db';
import { addDays, dayKey, dayRange, daysBetween, type DayKey } from '../../domain/dates';
import { fmtDayMonth, fmtDuration, fmtInt } from '../../domain/format';
import { insightCards, statOfWeek, trackRecord } from '../../domain/insightCards';
import { meanBetween, seriesOf, sorted, SPAN, type MeasureKey } from '../../domain/youStats';
import { Field, HUE } from '../../look/Page';
import { go, openSheet, setParam, useRoute } from '../../router';
import { Moved } from '../reports/Moved';
import { useYou } from './data';
import { TrackDetail } from './TrackDetail';
import { Bars, INK, Line, Ln, Loading, Pick, tint, YouPage } from './kit';

type You = NonNullable<ReturnType<typeof useYou>>;
type Key = Exclude<MeasureKey, 'protein'>;

const TRACKS: Record<Key, { name: string; group: string; unit: string; line?: boolean; fmt: (n: number) => string }> = {
  weight: { name: 'Weight', group: 'Body', unit: 'kg, latest reading', line: true, fmt: (n) => n.toFixed(1) },
  waist: { name: 'Measurements', group: 'Body', unit: 'in at the waist, latest reading', line: true, fmt: (n) => n.toFixed(1) },
  steps: { name: 'Steps', group: 'Movement', unit: 'steps a day', fmt: (n) => fmtInt(Math.round(n)) },
  sets: { name: 'Training', group: 'Movement', unit: 'sets', fmt: (n) => fmtInt(n) },
  kcal: { name: 'Nutrition', group: 'Food and sleep', unit: 'kcal a day', fmt: (n) => fmtInt(Math.round(n)) },
  sleep: { name: 'Sleep', group: 'Food and sleep', unit: 'a night', fmt: (n) => fmtDuration(n) },
};
const KEYS = Object.keys(TRACKS) as Key[];
/** Old links to tracks that are pages of their own now. */
const ELSEWHERE: Record<string, string> = { drinks: '/drinks', joints: '/body', readiness: '/body', compare: '/compare', own: '/tracks' };
/** Old links: the pages they used to open are these now. */
const LEGACY: Record<string, Key> = { shape: 'weight', training: 'sets', food: 'kcal', calories: 'kcal', protein: 'kcal', water: 'kcal' };

/** The names the visit counter has always used. */
const LEGACY_NAME: Record<string, string> = { weight: 'shape', waist: 'shape', calories: 'food', protein: 'food', water: 'food', kcal: 'food', sets: 'training' };
/** The days of a span, ending today, never before the first logged day. */
function spanRange(you: You, span: number): DayKey[] {
  const from = addDays(you.today, -(span - 1));
  return dayRange(from < you.start ? you.start : from, you.today);
}

/** The headline figure for a span: the latest reading, the sets done, or the daily average of logged days. */
function figure(you: You, k: Key, days: DayKey[]): number | undefined {
  const all = seriesOf(k, you);
  if (TRACKS[k].line) return sorted(all).pop()?.[1];
  if (k === 'sets') return days.some((d) => all.has(d)) ? days.reduce((n, d) => n + (all.get(d) ?? 0), 0) : undefined;
  // Today is not over, so it stays out of the averages.
  return meanBetween(all, days[0], addDays(you.today, -1));
}

function Chart({ you, k, days, h }: { you: You; k: Key; days: DayKey[]; h: number }) {
  const all = seriesOf(k, you);
  const values = days.map((d) => all.get(d));
  const label = `${TRACKS[k].name} by day, ${days.length} days`;
  if (!values.some((v) => v !== undefined)) return <p className="yo-p yo-soft">Nothing logged in these days.</p>;
  return TRACKS[k].line ? <Line values={values} h={h} colour={INK[k]} label={label} /> : <Bars values={values} h={h} colour={INK[k]} label={label} />;
}

/** The plain findings, one at a time: the stat of the week first, then whatever the days support. */
function WorthKnowing({ you }: { you: You }) {
  const forecasts = useLiveQuery(() => db.forecasts.toArray(), []);
  const [at, setAt] = useState(0);
  const found = useMemo(() => {
    const input = { today: you.today, settings: you.settings, days: you.days, entries: you.entries, sessions: you.sessions, sets: you.sets };
    const steps = seriesOf('steps', you);
    const out: { head: string; text?: string; evidence?: boolean }[] = [];
    const first = [...steps].filter(([d]) => d >= you.start && d <= addDays(you.start, SPAN - 1)).map(([, v]) => v);
    const lately = meanBetween(steps, addDays(you.today, -SPAN), addDays(you.today, -1), 5);
    if (daysBetween(you.start, you.today) >= SPAN * 2 && first.length >= 5 && lately !== undefined) {
      const best = Math.max(...first);
      out.push({ head: lately > best ? 'An ordinary day now beats your best day back then' : 'Your ordinary day, then and now', text: `You average ${fmtInt(Math.round(lately))} steps. Your best in the first 30 days was ${fmtInt(best)}, the dashed line.`, evidence: true });
    }
    const week = statOfWeek(input);
    if (week) out.push({ head: `${week.big} ${week.small}` });
    for (const c of insightCards(input)) if (c.text) out.push({ head: c.title, text: `${c.text} ${c.working ?? ''} ${c.confidence ?? ''}`.trim() });
    const rec = forecasts && trackRecord(forecasts);
    if (rec) out.push({ head: 'The app keeps score of itself', text: `Its forecasts landed in range ${rec.hit} of ${rec.total} times.` });
    return out;
  }, [you, forecasts]);
  const one = found[at % Math.max(1, found.length)];
  const steps = seriesOf('steps', you);
  const evidence = one?.evidence
    // The two stretches, with a gap of two bars between them.
    ? [...dayRange(you.start, addDays(you.start, SPAN - 1)).map((d) => steps.get(d)), null, null, ...dayRange(addDays(you.today, -SPAN), addDays(you.today, -1)).map((d) => steps.get(d))]
    : undefined;
  return (
    <Field name="Worth knowing" hue="#c9b3ff">
      {one ? (
        <>
          <h3 style={{ fontSize: 27 }}>{one.head}</h3>
          {evidence && (
            <>
              <Bars values={evidence} colour={INK.steps} colours={(i) => (i < SPAN ? '#4f8f92' : INK.steps)} label="Steps each day, first 30 days then last 30" floor={Math.max(...evidence.slice(0, SPAN).map((v) => v ?? 0))} />
              <div className="yo-ends"><small>First 30 days</small><small>Last 30 days</small></div>
            </>
          )}
          {one.text && <p className="yo-p">{one.text}</p>}
        </>
      ) : <p className="yo-p">Findings start after a couple of weeks of logging.</p>}
      <div className="lk-acts">
        <button type="button" className="lk-btn" onClick={() => go('/compare')}>Compare two</button>
        {found.length > 1 && <button type="button" className="lk-btn" onClick={() => setAt(at + 1)}>Another finding</button>}
      </div>
    </Field>
  );
}

export function TracksPage() {
  const you = useYou();
  if (!you) return <Loading />;
  const days = spanRange(you, SPAN);
  return (
    <YouPage title="Tracks and worth knowing">
      <WorthKnowing you={you} />
      <Field name="Tracks" hue={HUE.prog} end={<small>30 days</small>}>
        {KEYS.map((k, i) => {
          const v = figure(you, k, days);
          const t = TRACKS[k];
          return (
            <div key={k}>
              {t.group !== TRACKS[KEYS[i - 1]]?.group && <h3 className="yo-p">{t.group}</h3>}
              <button type="button" className="yo-trk" style={tint(INK[k])} onClick={() => go('/track', { k })}>
                <h3>{t.name}</h3>
                <b className={v === undefined ? 'none' : undefined}>{v === undefined ? 'Not logged' : <>{t.fmt(v)} <em>{t.unit}</em></>}</b>
                <Chart you={you} k={k} days={days} h={58} />
              </button>
            </div>
          );
        })}
        <Ln name="Drinks calendar" onClick={() => go('/drinks')} />
      </Field>
    </YouPage>
  );
}

export function TrackPage() {
  const you = useYou();
  const { params } = useRoute();
  const raw = params.get('k') ?? 'steps';
  // Achievements count which tracks were visited, by the names they have always had.
  const visit = LEGACY_NAME[raw] ?? raw;
  useEffect(() => {
    void bump('tracks', { value: `${dayKey()}|${visit}` });
  }, [visit]);
  if (ELSEWHERE[raw]) return <Moved to={ELSEWHERE[raw]} />;
  if (!you) return <Loading />;
  const k: Key = LEGACY[raw] ?? (KEYS.includes(raw as Key) ? (raw as Key) : 'steps');
  const t = TRACKS[k];
  const whole = daysBetween(you.start, you.today) + 1;
  const spans = [7, 30, whole].filter((n, i) => i === 2 || n < whole);
  const span = spans.includes(Number(params.get('n'))) ? Number(params.get('n')) : Math.min(30, whole);
  const days = spanRange(you, span);
  const v = figure(you, k, days);
  const all = seriesOf(k, you);
  const inSpan = sorted(all).filter(([d]) => d >= days[0] && d <= you.today);
  const hi = inSpan.length ? inSpan.reduce((a, b) => (b[1] > a[1] ? b : a)) : undefined;
  const lo = inSpan.length ? inSpan.reduce((a, b) => (b[1] < a[1] ? b : a)) : undefined;
  const protein = k === 'kcal' ? meanBetween(seriesOf('protein', you), days[0], addDays(you.today, -1)) : undefined;
  return (
    <YouPage title={t.name} parent="/tracks">
      <div className="lk-pad" style={tint(INK[k])}>
        <b className={`big lit${v === undefined ? ' words' : ''}`} style={{ fontSize: v === undefined ? 32 : 60 }}>{v === undefined ? 'Not logged' : t.fmt(v)}</b>
        <p className="yo-p">{t.unit}{t.line ? '' : `, over ${days.length} day${days.length === 1 ? '' : 's'}`}{protein === undefined ? '' : `, with ${fmtInt(Math.round(protein))} g protein a day`}</p>
        <Pick label="How far back" items={spans.map((n) => [String(n), n === whole ? `All ${n} days` : `${n} days`])} value={String(span)} onPick={(n) => setParam('n', n)} />
        <Chart you={you} k={k} days={days} h={180} />
        <div className="yo-ends"><small>{fmtDayMonth(days[0])}</small><small>{fmtDayMonth(you.today)}</small></div>
        {hi && <Ln name="Highest" sub={fmtDayMonth(hi[0])} value={t.fmt(hi[1])} onClick={() => go('/day', { d: hi[0] })} />}
        {lo && <Ln name="Lowest" sub={fmtDayMonth(lo[0])} value={t.fmt(lo[1])} onClick={() => go('/day', { d: lo[0] })} />}
        {k === 'steps' && <button type="button" className="lk-btn wide" onClick={() => openSheet('steps')}>Log steps</button>}
        {(k === 'waist' || k === 'weight') && <button type="button" className="lk-btn wide" onClick={() => openSheet(k === 'waist' ? 'waist' : 'morning')}>{k === 'waist' ? 'Log your waist' : 'Log your weight'}</button>}
        {k === 'sets' && <button type="button" className="lk-btn wide" onClick={() => go('/records')}>Personal records</button>}
      </div>
      <TrackDetail you={you} k={k} range={days} />
    </YouPage>
  );
}
