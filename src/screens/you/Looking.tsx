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
import { Bars, INK, Ln, Loading, YouPage } from './kit';
import { YearSquares } from './YearSquares';

const ERA_INKS = ['#cdc3ff', '#94cdff', '#a4f3cd', '#ffdc93'];

function Stretch({ name, when, fact, art, onClick, amber }: { name: string; when: string; fact: ReactNode; art?: ReactNode; onClick: () => void; amber?: boolean }) {
  return (
    <button type="button" className={`yo-stretch${amber ? ' amber' : ''}`} onClick={onClick}>
      {art}
      <h2>{name}</h2>
      <small>{when}</small>
      <p>{fact}</p>
    </button>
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
    <YouPage title="Looking back" sub="Pick a stretch of time">
      <div className="lk-pad">
        <Stretch name="Last week" when={`${fmtDayMonth(from)} to ${fmtDayMonth(to)}`} fact={walked(week)} art={<Bars values={week.stepsByDay} h={80} colour={INK.steps} label="Steps each day last week" />} onClick={() => go('/reports/week', { w: from })} />
        <Stretch name={`${monthLabel(month).replace(/ \d{4}$/, '')} so far`} when={`${fmtDayMonth(`${month}-01`)} to ${fmtDayMonth(today)}`} fact={walked(soFar)} art={<Bars values={soFar.stepsByDay} h={60} colour={INK.steps} label="Steps each day this month" />} onClick={() => go('/reports/month', { m: month })} />
        {you.start <= `${film}-31` && <Stretch amber name={`${monthLabel(film).replace(/ \d{4}$/, '')}, the film`} when="Last month" fact="Tap to play it." art={<b className="yo-play" aria-hidden="true">▶</b>} onClick={() => go('/film', { m: film })} />}
        <Stretch name="Your year so far" when={`${span} day${span === 1 ? '' : 's'}, from ${fmtDayMonth(you.start)}`} fact="Day one, today and the almanac." art={<YearSquares you={you} />} onClick={() => go('/year')} />
        {memory && then && (
          <Stretch name="On this day" when={`${memory.label.replace(/ today$/, '')}, ${fmtDayShort(memory.date)}`} fact={walked(then)} onClick={() => { void bump('onthisday', { day: today }); go('/day', { d: memory.date }); }} />
        )}
        <Stretch name="Eras" when={`Since ${fmtDayMonth(you.start)}`} fact={`${list.length} so far. The latest is ${list[list.length - 1].name}.`} art={<div className="yo-eras" aria-hidden="true">{list.map((e, i) => <i key={e.n} style={{ flex: Math.max(20, daysBetween(e.from, e.to) + 1), background: ERA_INKS[i % 4] }} />)}</div>} onClick={() => go('/momentum')} />
        <Stretch name="Goal day" when={goal ? (goal > today ? `Opens ${fmtDayMonth(goal)}, in ${fmtInt(daysBetween(today, goal))} days` : `Opened ${fmtDayMonth(goal)}`) : 'No day picked yet'} fact="Sealed until your goal day." onClick={() => go('/reveal')} />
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
