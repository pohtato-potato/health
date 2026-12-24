/** Weeks and records, all reports, and one week or month. */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { saveBackup } from '../../db/backup';
import { patchSettings } from '../../db/actions';
import { db } from '../../db/db';
import { useFoods, useSightings } from '../../db/hooks';
import { addDays, dayRange, weekStart, type DayKey } from '../../domain/dates';
import { backupLine } from '../../domain/dueLines';
import { fmtDayMonth, fmtDuration, fmtInt } from '../../domain/format';
import { monthLabel } from '../../domain/goTo';
import { sleepMinutes } from '../../domain/rings';
import { assessment, monthsWithData, sleepProfile, topFives, tryNext } from '../../domain/monthReport';
import { usualWake } from '../../domain/wake';
import { storyWeek, suggestOneThing, weekNumber, weekStats } from '../../domain/weekly';
import { storyChapters, weeksWithData } from '../../domain/weeklyStory';
import { lastWeek, liftRecords, seriesOf, spanStats } from '../../domain/youStats';
import { Field, HUE } from '../../look/Page';
import { go, openSheet, setParam, useRoute } from '../../router';
import { dayRings } from '../../state/derived';
import { useToast } from '../../ui/Toasts';
import { CorrectionNotes } from '../reports/CorrectionNotes';
import { useMonthInput } from '../reports/useMonthInput';
import { useYou } from './data';
import { STORY_SEEN_KEY } from './DueLines';
import { Bars, INK, Ln, Loading, Pick, tint, YouPage } from './kit';

/** Report bars are pale white, as on the board. */
const PALE = '#e8fbff';

type You = NonNullable<ReturnType<typeof useYou>>;

const monthEnd = (m: string): DayKey => dayRange(`${m}-01`, addDays(`${m}-28`, 6)).filter((d) => d.startsWith(m)).pop()!;

function Tile({ you, from, to, name, sub, onClick }: { you: You; from: DayKey; to: DayKey; name: string; sub: string; onClick: () => void }) {
  const s = spanStats(you, from, to);
  return (
    <button type="button" onClick={onClick}>
      <h3>{name}</h3>
      <small>{sub}</small>
      <div style={{ margin: '10px 0' }}><Bars values={s.stepsByDay} h={120} colour={PALE} label={`Steps each day, ${name}`} /></div>
      <b style={{ color: s.steps === undefined ? undefined : INK.steps }}>{s.steps === undefined ? 'Not logged' : fmtInt(s.steps)}</b>steps
      {s.workouts > 0 && <><b style={{ color: INK.sets }}>{s.workouts}</b>workout{s.workouts === 1 ? '' : 's'}</>}
    </button>
  );
}

export function WeeksPage() {
  const you = useYou();
  if (!you) return <Loading />;
  const [from, to] = lastWeek(you.today);
  const month = you.today.slice(0, 7);
  const name = monthLabel(month).replace(/ \d{4}$/, '');
  const top = liftRecords(you.sets)[0];
  return (
    <YouPage title="Weeks and records">
      <Field name="Lately" hue={HUE.back}>
        <div className="yo-tiles">
          <Tile you={you} from={from} to={to} name="Last week" sub={`${fmtDayMonth(from)} to ${fmtDayMonth(to)}`} onClick={() => go('/reports/week', { w: from })} />
          <Tile you={you} from={`${month}-01`} to={you.today} name={name} sub="So far" onClick={() => go('/reports/month', { m: month })} />
        </div>
        {top ? (
          <button type="button" className="lk-ln" style={{ display: 'block', marginTop: 18, ...tint(INK.gold) }} onClick={() => go('/records')}>
            <small>Latest record, {fmtDayMonth(top.date)}</small>
            <b className="big lit" style={{ fontSize: 48 }}>{top.kg} kg × {top.reps}</b>
            {top.exercise}, up {+(top.kg - top.wasKg).toFixed(2)} kg since {fmtDayMonth(top.wasDate)}
          </button>
        ) : <p className="yo-p">Your first record shows here once a lift goes up.</p>}
        <button type="button" className="lk-btn wide" onClick={() => go('/records')}>All personal records</button>
        <Ln name="All reports" sub="Weeks and months" onClick={() => go('/reports')} />
      </Field>
    </YouPage>
  );
}

export function ReportsPage() {
  const you = useYou();
  const { params } = useRoute();
  if (!you) return <Loading />;
  const by = params.get('by') === 'months' ? 'months' : 'weeks';
  const weeks = [weekStart(you.today), ...weeksWithData(you.days, you.sessions, you.today)];
  const months = [...new Set([you.today.slice(0, 7), ...monthsWithData(you.days, you.today)])];
  const row = (from: DayKey, to: DayKey, name: string, open: () => void) => {
    const s = spanStats(you, from, to);
    return (
      <button key={from} type="button" className="yo-trk" onClick={open} style={tint(INK.steps)}>
        <h3>{name}</h3>
        <small>{s.steps === undefined ? 'Steps not logged' : `${fmtInt(s.steps)} steps`}{s.workouts > 0 && `, ${s.workouts} workout${s.workouts === 1 ? '' : 's'}`}</small>
        <Bars values={s.stepsByDay} h={44} colour={PALE} label={`Steps each day, ${name}`} />
      </button>
    );
  };
  return (
    <YouPage title="All reports" sub="Each shape is that stretch of walking" parent="/weeks">
      <div className="lk-pad">
        <Pick label="Show" items={[['weeks', 'Weeks'], ['months', 'Months']]} value={by} onPick={(v) => setParam('by', v)} />
        {by === 'weeks'
          ? weeks.map((w) => row(w, addDays(w, 6), w === weekStart(you.today) ? 'This week' : `Week ${weekNumber(w)}, ${fmtDayMonth(w)} to ${fmtDayMonth(addDays(w, 6))}`, () => go('/reports/week', { w })))
          : months.map((m) => row(`${m}-01`, monthEnd(m), monthLabel(m), () => go('/reports/month', { m })))}
      </div>
    </YouPage>
  );
}

const HABITS: [string, string][] = [['Steps', INK.steps], ['Sleep', INK.sleep], ['Protein', INK.protein], ['Calories', INK.kcal], ['Training', INK.sets], ['Weigh in', INK.weight]];

/** Each habit, day by day: met, not met, or nothing logged. */
function habits(you: You, days: DayKey[]) {
  const dayBy = new Map(you.days.map((d) => [d.date, d]));
  const food = new Map<DayKey, You['entries']>();
  for (const e of you.entries) food.set(e.date, [...(food.get(e.date) ?? []), e]);
  const trained = new Set(you.sessions.filter((s) => s.status === 'done').map((s) => s.date));
  const sleep = seriesOf('sleep', you);
  return HABITS.map(([name, colour]) => ({
    name, colour,
    marks: days.map((d): boolean | undefined => {
      if (d > you.today) return undefined;
      const day = dayBy.get(d);
      const { rings, targets } = dayRings(you.settings, d, day, food.get(d) ?? []);
      if (name === 'Steps') return day?.steps === undefined ? undefined : rings.steps.closed;
      if (name === 'Sleep') return day?.sleep ? sleepMinutes(day.sleep.asleep, day.sleep.woke) >= targets.sleepMin && sleep.has(d) : undefined;
      if (name === 'Protein') return food.has(d) ? rings.protein.closed : undefined;
      if (name === 'Calories') return food.has(d) ? rings.kcal.closed : undefined;
      // A day without a session is not a miss: there is just nothing logged.
      if (name === 'Training') return trained.has(d) ? true : undefined;
      return day?.weightKg === undefined ? undefined : true;
    }),
  }));
}

function HabitRows({ you, days: whole }: { you: You; days: DayKey[] }) {
  // Days still to come are not days that went unlogged.
  const days = whole.filter((d) => d <= you.today);
  return (
    <>
      <p className="yo-p yo-soft">Filled: met. Outline: not met. Dash: not logged.</p>
      {habits(you, days).map((h) => {
        const met = h.marks.filter((m) => m === true).length;
        const size = whole.length > 7 ? 16 : 7;
        return (
          <div key={h.name} className="yo-cmp">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{h.name}</span><span style={{ color: h.colour }}>{met} of {days.length}</span></div>
            <div role="img" aria-label={`${h.name}: met on ${met} days, not met on ${h.marks.filter((m) => m === false).length}, not logged on ${h.marks.filter((m) => m === undefined).length}`} style={{ display: 'grid', gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, gap: 4, marginTop: 8 }}>
              {h.marks.map((m, i) => <i key={i} style={{ height: 18, borderRadius: 6, display: 'grid', placeItems: 'center', fontStyle: 'normal', fontSize: 15, lineHeight: 1, background: m ? h.colour : 'transparent', border: `2px ${m === undefined ? 'dashed #7b8c99' : `solid ${h.colour}`}` }} />)}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** A sentence of your own about this stretch, saved as you type. */
function YourLine({ id, mode, saved }: { id: string; mode: 'week' | 'month'; saved: string }) {
  const [text, setText] = useState(saved);
  const save = (v: string) => {
    setText(v);
    void patchSettings((s) => {
      const { [id]: _old, ...rest } = s.lines ?? {};
      return { lines: v ? { ...rest, [id]: v } : rest };
    });
  };
  return (
    <Field name="Your line" hue="#c9b3ff">
      <div className="yo-form">
        <label htmlFor="yo-line">What made this {mode} what it was?</label>
        <textarea id="yo-line" value={text} placeholder="A sentence is plenty" onChange={(e) => save(e.target.value)} />
        <p className="yo-p yo-soft">Saved as you type.</p>
      </div>
    </Field>
  );
}

/** One week or month. It reads that stretch only, so an old one opens as it was. */
export function ReportPage({ mode }: { mode: 'week' | 'month' }) {
  const you = useYou();
  const input = useMonthInput();
  const sightings = useSightings();
  const foods = useFoods();
  const { params } = useRoute();
  const toast = useToast();
  const [draft, setDraft] = useState<string>();
  const corrections = useLiveQuery(() => db.corrections.toArray(), []);
  const today = you?.today ?? '';
  const latest = today ? storyWeek(today) : '';
  const week = params.get('w') ?? latest;
  const month = params.get('m') ?? today.slice(0, 7);
  const nextWeek = week ? addDays(week, 7) : '';
  const note = useLiveQuery(() => (week ? db.weeks.get(week) : undefined), [week]);
  const nextNote = useLiveQuery(() => (nextWeek ? db.weeks.get(nextWeek) : undefined), [nextWeek]);
  const current = mode === 'week' && !!week && week === latest;

  useEffect(() => {
    if (!current) return;
    void db.weeks.get(week).then((n) => db.weeks.put({ ...(n ?? { id: week }), recapSeenAt: Date.now() }));
    try {
      localStorage.setItem(STORY_SEEN_KEY, week);
    } catch {
      // Then the line stays on You a little longer. Nothing is lost.
    }
  }, [week, current]);

  if (!you || !input || !sightings || !foods || !corrections) return <Loading />;
  const from = mode === 'week' ? week : `${month}-01`;
  const to = mode === 'week' ? addDays(week, 6) : monthEnd(month);
  const days = dayRange(from, to);
  const s = spanStats(you, from, to);
  const sleeps = days.flatMap((d) => seriesOf('sleep', you).get(d) ?? []);
  const chapters = mode === 'week' ? storyChapters(week, { settings: you.settings, days: you.days, entries: you.entries, sessions: you.sessions, sets: you.sets, sightings }) : [];
  const finding = chapters.find((c) => c.id === 'finding');
  const road = chapters.find((c) => c.id === 'road');
  const next = chapters.find((c) => c.id === 'next');
  const grades = mode === 'month' ? assessment(month, input) : [];
  const top = mode === 'month' ? topFives(month, input) : undefined;
  const sleep = mode === 'month' ? sleepProfile(month, input) : undefined;
  const thing = draft ?? nextNote?.oneThing ?? (mode === 'week' ? suggestOneThing(weekStats(you.settings, week, you.days, you.entries, you.sessions, you.sets), you.settings, foods, usualWake(you.days, to)) : '');
  const backup = current ? backupLine(you.settings, you.today, you.days) : undefined;
  const empty = s.steps === undefined && !s.sets && !sleeps.length && !you.entries.some((e) => e.date >= from && e.date <= to);
  const title = mode === 'month' ? monthLabel(month) : week === weekStart(you.today) ? 'This week' : `Week ${weekNumber(week)}`;

  return (
    <YouPage title={title} sub={mode === 'week' ? `${fmtDayMonth(from)} to ${fmtDayMonth(to)}` : undefined} parent="/reports">
      <div className="lk-pad">
        <Pick label="Report length" items={[['week', 'Week'], ['month', 'Month']]} value={mode} onPick={(v) => go(`/reports/${v}`, v === 'week' ? { w: weekStart(to > you.today ? you.today : to) } : { m: to.slice(0, 7) }, { replace: true })} />
        {empty ? <h2>Nothing was logged</h2> : <h1>{s.steps === undefined ? 'Steps not logged' : `${fmtInt(s.steps)} steps`}</h1>}
        {s.workouts > 0 && <p className="yo-p">{s.workouts} workout{s.workouts === 1 ? '' : 's'}, {s.sets} set{s.sets === 1 ? '' : 's'}{sleeps.length ? `, ${fmtDuration(sleeps.reduce((a, b) => a + b, 0) / sleeps.length)} asleep a night` : ''}</p>}
        <Bars values={s.stepsByDay} h={100} colour={PALE} label="Steps each day" />
        <small>Steps each day</small>
        {road?.id === 'road' && <p className="yo-p">On the road: around {road.reached}.{road.ahead && road.aheadKm !== undefined ? ` ${road.ahead} is ${fmtInt(road.aheadKm)} km ahead.` : ''}</p>}
        {mode === 'month' && !empty && <button type="button" className="lk-btn wide" onClick={() => go('/film', { m: month })}>Play the month’s film</button>}
      </div>
      {!empty && <Field name="How each habit went" hue={HUE.list}><HabitRows you={you} days={days} /></Field>}
      {finding?.id === 'finding' && <Field name="One finding" hue={HUE.meal}><h3>{finding.finding.text}</h3><p className="yo-p yo-soft">{finding.finding.working}</p></Field>}
      {grades.length > 0 && (
        <Field name="Assessed" hue={HUE.meal}>
          {grades.map((g) => <Ln key={g.area} name={g.area} sub={g.why} value={g.word} />)}
          {tryNext(grades) && <p className="yo-p"><b>Try next:</b> {tryNext(grades)}</p>}
        </Field>
      )}
      {top && (top.steps.length > 0 || top.lifts.length > 0 || sleep) && (
        <Field name="The biggest" hue={HUE.next}>
          {top.steps.map((d) => <Ln key={d.date} name={fmtDayMonth(d.date)} sub="Step day" value={fmtInt(d.steps)} onClick={() => go('/day', { d: d.date })} />)}
          {top.lifts.map((l) => <Ln key={l.name} name={l.name} sub="Most-trained lift" value={`${l.sets} sets`} />)}
          {sleep && <Ln name="Longest night" sub={fmtDayMonth(sleep.longest.date)} value={fmtDuration(sleep.longest.min)} />}
          {sleep && <Ln name="Shortest night" sub={fmtDayMonth(sleep.shortest.date)} value={fmtDuration(sleep.shortest.min)} />}
        </Field>
      )}
      {mode === 'week' && (note?.oneThing || current) && (
        <Field name="One thing" hue={HUE.night}>
          {next?.id === 'next' && next.stop && next.stepsPerDay !== undefined && next.by && <p className="yo-p">{next.stop} is next: {fmtInt(next.stepsPerDay)} steps a day gets you there by {fmtDayMonth(next.by)}.</p>}
          {note?.oneThing && (
            <>
              <p className="yo-p">You picked: {note.oneThing}</p>
              {current ? <Pick label="Did it happen?" items={[['yes', 'It happened'], ['no', 'Not this time']]} value={note.done === undefined ? '' : note.done ? 'yes' : 'no'} onPick={(v) => void db.weeks.put({ ...note, done: v === 'yes' })} />
                : note.done !== undefined && <p className="yo-p yo-soft">{note.done ? 'It happened.' : 'Not that time.'}</p>}
            </>
          )}
          {current && (
            <div className="yo-form">
              <label htmlFor="yo-thing">One thing for this week</label>
              <textarea id="yo-thing" value={thing} onChange={(e) => setDraft(e.target.value)} />
              <button type="button" className="lk-btn" onClick={() => void db.weeks.put({ ...(nextNote ?? { id: nextWeek }), oneThing: thing }).then(() => toast({ text: 'Saved for this week', sub: 'Next week asks how it went.' }))}>{nextNote?.oneThing === thing ? 'Saved' : 'Keep this'}</button>
            </div>
          )}
        </Field>
      )}
      {current && (
        <Field name="Keep it safe" hue={HUE.tool}>
          <button type="button" className="lk-btn wide" onClick={() => openSheet('waist')}>Log your waist</button>
          {backup && <p className="yo-p">{backup}</p>}
          <button type="button" className="lk-btn wide" onClick={() => void saveBackup().then((r) => { if (r !== 'cancelled') toast({ text: 'Backup saved', tone: 'sage' }); }).catch((e: Error) => toast({ text: e.message }))}>Back up now</button>
        </Field>
      )}
      <YourLine key={mode === 'week' ? week : month} id={mode === 'week' ? week : month} mode={mode} saved={you.settings.lines?.[mode === 'week' ? week : month] ?? ''} />
      <div className="lk-pad">
        <CorrectionNotes from={from} to={to} list={corrections} />
        <button type="button" className="lk-btn wide" onClick={() => go('/reports/corrections')}>Put a number right</button>
      </div>
    </YouPage>
  );
}
