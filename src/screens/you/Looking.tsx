/** Looking back: pick a stretch of time. It sits in front of reports, the year, the film and goal day. */
import { useState, type ReactNode } from 'react';
import { bump } from '../../db/actions';
import { useSeasonStart } from '../../db/hooks';
import { daysBetween } from '../../domain/dates';
import { lastMonth } from '../../domain/film';
import { fmtDayMonth, fmtDayShort, fmtInt } from '../../domain/format';
import { monthLabel } from '../../domain/goTo';
import { tally, type Tally } from '../../domain/tallies';
import { eras, lastWeek, seriesOf, spanStats } from '../../domain/youStats';
import { Field, HUE } from '../../look/Page';
import { go } from '../../router';
import { ChallengeCard } from '../../state/Challenge';
import { dayRings, stepTallyFor, trainingTallyFor } from '../../state/derived';
import { memoryDates } from '../OnThisDay';
import { ReviewSheet, reviewDue } from '../Review';
import { useYou } from './data';
import { ERA_INKS, Ln, Loading, YouPage } from './kit';
import { YearSquares } from './YearSquares';

/** A window of first light (a night skyline over a dusk horizon) with the words under it. */
function Stretch({ name, when, fact, art, onClick, label }: { name: string; when: string; fact: ReactNode; art?: ReactNode; onClick: () => void; label?: string }) {
  return (
    <button type="button" className="yo-stretch" onClick={onClick} aria-label={label}>
      {art && <span className="yo-window">{art}</span>}
      <span className="yo-say">
        <b>{name}</b>
        <small>{when}</small>
        <span>{fact}</span>
      </span>
    </button>
  );
}

/** One bar a day, by steps. A day with nothing logged is a small mark, never a zero bar. */
function Skyline({ values, letters, label }: { values: (number | undefined)[]; letters?: string[]; label: string }) {
  const top = Math.max(1, ...values.map((v) => v ?? 0));
  return (
    <span className={`yo-skyline${letters ? ' seven' : ''}`} role="img" aria-label={label}>
      {values.map((v, i) => (
        <span key={i}>
          <i className={v === undefined ? 'none' : undefined} style={v === undefined ? undefined : { height: Math.max(4, (v / top) * 84) }} />
          {letters && <em>{letters[i]}</em>}
        </span>
      ))}
    </span>
  );
}

export function LookingPage() {
  const you = useYou();
  const seasonStart = useSeasonStart() ?? undefined;
  const [review, setReview] = useState(false);
  if (!you) return <Loading />;
  const { today, settings } = you;
  const [from, to] = lastWeek(today);
  const week = spanStats(you, from, to);
  const month = today.slice(0, 7);
  const soFar = spanStats(you, `${month}-01`, today);
  const film = lastMonth(today);
  const monthName = monthLabel(month).replace(/ \d{4}$/, '');
  const filmDays = new Date(Number(film.slice(0, 4)), Number(film.slice(5, 7)), 0).getDate();
  const span = daysBetween(you.start, today) + 1;
  const logged = new Set([...seriesOf('steps', you).keys(), ...you.entries.map((e) => e.date)]);
  const memory = memoryDates(today).find((m) => logged.has(m.date));
  const then = memory && spanStats(you, memory.date, memory.date);
  const list = eras(settings, you.start, today);
  const goal = settings.goalDate;
  const phase = settings.plan?.phases?.find((p) => today >= p.from && today <= p.to);
  const dayBy = new Map(you.days.map((d) => [d.date, d]));
  const perfect = [...logged].filter((d) => d <= today && dayRings(settings, d, dayBy.get(d), you.entries.filter((e) => e.date === d)).rings.perfect);
  const tallies: [string, Tally, string][] = [
    // A tally of nothing logged is missing, not zero.
    ...(you.days.some((d) => d.steps !== undefined) ? [['Days at the step goal', stepTallyFor(settings, you.days, today, seasonStart), 'days'] as [string, Tally, string]] : []),
    ...(you.sessions.length ? [['Sessions', trainingTallyFor(you.sessions, today, seasonStart), 'done'] as [string, Tally, string]] : []),
    ...(logged.size ? [['Perfect days', tally(perfect, today, seasonStart), 'days'] as [string, Tally, string]] : []),
  ];
  const walked = (s: typeof week) => `${s.steps === undefined ? 'Steps not logged' : `${fmtInt(s.steps)} steps`}${s.workouts ? `, ${s.workouts} workout${s.workouts === 1 ? '' : 's'}` : ''}.`;

  return (
    <YouPage title="Looking back">
      <div className="lk-pad">
        <h1>Pick a stretch of time</h1>
        <p className="yo-p yo-soft">Newest first. Tap one to open it.</p>
        <Stretch name="Last week" when={`${fmtDayMonth(from)} to ${fmtDayMonth(to)}`} fact={walked(week)} art={<Skyline values={week.stepsByDay} letters={['M', 'T', 'W', 'T', 'F', 'S', 'S']} label={`Steps each day last week: ${week.stepsByDay.map((v) => (v === undefined ? 'not logged' : fmtInt(v))).join(', ')}`} />} onClick={() => go('/reports/week', { w: from })} />
        <Stretch name={`${monthName} so far`} when={`${fmtDayMonth(`${month}-01`)} to ${fmtDayMonth(today)}`} fact={walked(soFar)} art={<><Skyline values={soFar.stepsByDay} label="Steps each day this month" /><span className="yo-ends"><em>{fmtDayMonth(`${month}-01`)}</em><em>Steps each day</em><em>Today</em></span></>} onClick={() => go('/reports/month', { m: month })} />
        {you.start <= `${film}-31` && (
          <Stretch name={`${monthLabel(film).replace(/ \d{4}$/, '')}, the film`} when="Last month" fact="Tap to play it." onClick={() => go('/film', { m: film })}
            art={<span className="yo-film" aria-hidden="true"><b>{monthLabel(film).replace(/ \d{4}$/, '')}</b><em>{filmDays}</em><small>{filmDays === 1 ? 'day' : 'days'}</small><i /></span>} />
        )}
        <Stretch name="Your year so far" when={`${span} day${span === 1 ? '' : 's'}, from ${fmtDayMonth(you.start)}`} fact="Day one, today and the almanac." art={<YearSquares you={you} />} onClick={() => go('/year')} />
        {memory && then && (
          <Stretch name="On this day" when={`${memory.label.replace(/ today$/, '')}, ${fmtDayShort(memory.date)}`} fact={walked(then)} onClick={() => { void bump('onthisday', { day: today }); go('/day', { d: memory.date }); }}
            art={<span className="yo-then">{then.steps === undefined ? <b className="none">Steps not logged</b> : <><b>{fmtInt(then.steps)}</b><em>steps that day</em></>}</span>} />
        )}
        <Stretch name="Eras" when={`Since ${fmtDayMonth(you.start)}`} fact={`${list.length} so far. The latest is ${list[list.length - 1].name}.`} onClick={() => go('/momentum', { all: '1' })}
          art={<><span className="yo-eras" aria-hidden="true">{list.map((e, i) => <i key={e.n} style={{ flex: Math.max(20, daysBetween(e.from, e.to) + 1), background: ERA_INKS[i % ERA_INKS.length] }} />)}</span><span className="yo-key">{list.map((e, i) => <span key={e.n}><i style={{ background: ERA_INKS[i % ERA_INKS.length] }} aria-hidden="true" />{e.name}</span>)}</span></>} />
        <div className="yo-later">
          <h2>For later: sealed until your goal day</h2>
          <p className="yo-p">Pick a day, and what is inside stays shut until then.</p>
          <button type="button" className="yo-sealed" onClick={() => go('/reveal')}>
            <b>Goal day</b>
            <small>{goal ? (goal > today ? `Opens ${fmtDayMonth(goal)}, in ${fmtInt(daysBetween(today, goal))} days` : `Opened ${fmtDayMonth(goal)}`) : 'No day picked yet'}</small>
          </button>
        </div>
        <Ln name="All reports" sub="Every week and month" onClick={() => go('/reports')} />
      </div>

      <Field name="Where you are" hue={HUE.prog}>
        {phase && <><h3>{phase.title}</h3><p className="yo-p">{phase.text}</p><p className="yo-p yo-soft">{fmtDayMonth(phase.from)} to {fmtDayMonth(phase.to)}</p></>}
        <p className="yo-p">The last 28 days, with today.</p>
        {tallies.map(([name, t, unit]) => <Ln key={name} name={name} sub={`${t.season} ${seasonStart ? 'this season' : 'so far'}, record ${t.best28} in 28 days`} value={`${t.last28} ${unit}`} />)}
        <button type="button" className="lk-btn wide" onClick={() => setReview(true)}>Monthly review with Claude{reviewDue(settings, today) ? ', new' : ''}</button>
      </Field>
      <div className="lk-pad"><ChallengeCard /></div>
      {review && <ReviewSheet onClose={() => setReview(false)} />}
    </YouPage>
  );
}
