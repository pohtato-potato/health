/** Any day: who you were on it. Everything here is worked out from what had been logged by then. */
import { useEffect, useState } from 'react';
import { addDays, daysBetween, weekStart, type DayKey } from '../../domain/dates';
import { firsts, milestones } from '../../domain/earned';
import { fmtDayMonth, fmtDayShort, fmtDuration, fmtInt } from '../../domain/format';
import { momentumOn, momentumSeries } from '../../domain/momentum';
import { bodyChange, eras, meanBetween, roman, seriesOf, spanStats } from '../../domain/youStats';
import { Field, HUE } from '../../look/Page';
import { go, setParam, useRoute } from '../../router';
import { useSightings } from '../../db/hooks';
import { DayPick } from '../../ui/DateChip';
import { Icon } from '../../ui/Icon';
import { changeWords, ThenAndNow } from './ThenAndNow';
import { useYou } from './data';
import { Arrow, Bars, ERA_INKS, Figures, GlowLine, INK, Ln, Loading, Roman, tint, YouPage } from './kit';

/** Every day as a bar in its era's colour, by steps, with a white marker on the chosen one. A day with no steps logged is a small mark. */
function DayBars({ last, at, values, colour }: { last: number; at: number; values: (i: number) => number | undefined; colour: (i: number) => string }) {
  const all = Array.from({ length: last + 1 }, (_, i) => values(i));
  const top = Math.max(1, ...all.map((v) => v ?? 0));
  const w = all.length * 2;
  return (
    <svg viewBox={`0 0 ${w} 56`} preserveAspectRatio="none" aria-hidden="true">
      {all.map((v, i) => v === undefined
        ? <rect key={i} x={i * 2} y="53" width="1.2" height="3" fill="#7b8c99" />
        : <rect key={i} x={i * 2} y={56 - Math.max(4, (v / top) * 54)} width="1.5" height={Math.max(4, (v / top) * 54)} fill={colour(i)} opacity={i <= at ? 1 : 0.32} />)}
      <rect x={Math.max(0, Math.min(w - w / 70, at * 2 + 1 - w / 140))} width={w / 70} height="56" fill="#fffdf2" />
    </svg>
  );
}

export function DayPage() {
  const you = useYou();
  const sightings = useSightings();
  const { params } = useRoute();
  const [playing, setPlaying] = useState(false);
  const last = you ? daysBetween(you.start, you.today) : 0;
  const asked = params.get('d');
  const n = you ? Math.max(0, Math.min(last, asked ? daysBetween(you.start, asked) : last)) : 0;
  const move = (to: number) => you && setParam('d', addDays(you.start, Math.max(0, Math.min(last, to))));
  useEffect(() => {
    if (!playing) return;
    if (n >= last) { setPlaying(false); return; }
    const t = window.setTimeout(() => move(n + Math.max(1, Math.round(last / 60))), 220);
    return () => window.clearTimeout(t);
  }, [playing, n, last]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!you || !sightings) return <Loading />;

  const day: DayKey = addDays(you.start, n);
  const upTo = (m: Map<DayKey, number>) => new Map([...m].filter(([d]) => d <= day));
  const weight = bodyChange(upTo(seriesOf('weight', you)));
  const waist = bodyChange(upTo(seriesOf('waist', you)));
  const lastOfMap = (m: Map<DayKey, number>) => [...upTo(m)].sort((a, b) => a[0].localeCompare(b[0])).pop();
  const w = lastOfMap(seriesOf('weight', you));
  const t = lastOfMap(seriesOf('waist', you));
  const steps = meanBetween(seriesOf('steps', you), addDays(day, -6), day);
  const sleep = meanBetween(seriesOf('sleep', you), addDays(day, -6), day);
  const mom = momentumOn(day, you);
  const list = eras(you.settings, you.start, you.today);
  const era = list.find((e) => day >= e.from && day <= e.to);
  const week = spanStats(you, weekStart(day), addDays(weekStart(day), 6));
  const happened = [...firsts({ days: you.days, sessions: you.sessions, sets: you.sets, sightings }), ...milestones({ days: you.days, sessions: you.sessions })]
    .filter((x) => x.date <= day).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  // A reading from an earlier day says which day it was taken on.
  const read = (r: [DayKey, number], unit: string, verb: string, change: string) =>
    cell(`${r[1].toFixed(1)} ${unit}`, r[0] !== day ? `${verb} ${fmtDayMonth(r[0])}${change ? `, ${change.toLowerCase()}` : ''}` : change || verb, unit === 'kg' ? INK.weight : INK.waist);
  const cell = (v: string | undefined, sub: string, colour: string) => (
    <div style={tint(colour)}><b className={v === undefined ? 'none' : undefined}>{v ?? 'Not logged'}</b><small>{sub}</small></div>
  );

  return (
    <YouPage title="Any day" end={<button type="button" className="lk-btn" onClick={() => { if (!playing && n >= last) move(0); setPlaying(!playing); }}>{playing ? 'Stop' : `Play all ${last + 1}`}</button>}>
      <div className="lk-pad" style={tint(INK.era)}>
        <small>You, on day</small>
        <b className="big lit" style={{ fontSize: 76 }}>{n + 1}</b>
        <h2 className="yo-dayh">
          <DayPick className="lk-btn daypick" value={day} min={you.start} max={you.today} onChange={(d) => { setPlaying(false); setParam('d', d); }} label={`Pick a day, showing ${fmtDayShort(day)}`}>
            <Icon name="calendar" size={22} stroke={1.8} />
            <span>{fmtDayShort(day)}{day === you.today ? ', today' : ''}</span>
          </DayPick>
        </h2>
        <div className="yo-anyn">
          {w ? read(w, 'kg', 'weighed', weight ? changeWords(weight.delta, { body: true, unit: 'kg', less: 'lighter', more: 'heavier' }) : '') : cell(undefined, 'weight', INK.weight)}
          {t ? read(t, 'in', 'measured', waist ? changeWords(waist.delta, { body: true, unit: 'in', less: 'smaller', more: 'bigger' }) : '') : cell(undefined, 'waist', INK.waist)}
          {cell(steps === undefined ? undefined : fmtInt(Math.round(steps)), 'steps a day that week', INK.steps)}
          {cell(sleep === undefined ? undefined : fmtDuration(sleep), 'a night that week', INK.sleep)}
        </div>
      </div>
      <Field name="Momentum" hue={HUE.mom} end={mom === undefined ? undefined : <b className="yo-mom" style={tint(INK.momentum)}>{mom}<span className="yo-of">of 100</span></b>}>
        {mom === undefined ? <p className="yo-p">No score yet on this day.</p> : (
          <>
            <p className="yo-soft">How steadily you had kept your habits by this day.</p>
            <GlowLine values={momentumSeries(day, you)} span={20} label={`Momentum in the four weeks to ${fmtDayShort(day)}`} />
          </>
        )}
      </Field>
      {era && (
        <Field name={era.current ? 'Current era' : 'The era you were in'} hue={HUE.era}>
          <button type="button" className="yo-era" onClick={() => go('/momentum', { all: '1' })}>
            <Roman colour={ERA_INKS[(era.n - 1) % ERA_INKS.length]}>{roman(era.n)}</Roman>
            <span><h3>{era.name}</h3><small>Day {daysBetween(era.from, day) + 1} of it</small></span>
          </button>
        </Field>
      )}
      <ThenAndNow you={you} at={day === you.today ? undefined : day} name={day === you.today ? 'Then and now' : `Day one, and day ${n + 1}`} />
      {happened.length > 0 && (
        <Field name="Just happened" hue={HUE.day}>
          {happened.map((x) => <Ln key={x.id} name={x.text} sub={x.date === day ? 'That very day' : `${daysBetween(x.date, day)} day${daysBetween(x.date, day) === 1 ? '' : 's'} earlier`} />)}
        </Field>
      )}
      <Field name="That week" hue={HUE.back}>
        <Bars values={week.stepsByDay} colour={INK.steps} label="Steps, Monday to Sunday" />
        <Figures items={[{ v: week.steps === undefined ? undefined : fmtInt(week.steps), label: 'steps', c: INK.steps }, ...(week.workouts ? [{ v: fmtInt(week.workouts), label: 'workouts', c: INK.sets }] : [])]} />
        <button type="button" className="lk-btn wide" onClick={() => go('/reports/week', { w: week.from })}>Open that week’s report</button>
      </Field>
      <div className="yo-dock">
        <button type="button" className="lk-btn" aria-label="One day back" disabled={n === 0} onClick={() => move(n - 1)}><Arrow to="left" /></button>
        <div className="yo-scrub">
          <DayBars last={last} at={n} values={(i) => seriesOf('steps', you).get(addDays(you.start, i))} colour={(i) => ERA_INKS[Math.max(0, list.findIndex((e) => addDays(you.start, i) >= e.from && addDays(you.start, i) <= e.to)) % ERA_INKS.length]} />
          <input type="range" min={0} max={last} value={n} aria-label="Day" aria-valuetext={`Day ${n + 1}, ${fmtDayShort(day)}`} onChange={(e) => { setPlaying(false); move(Number(e.target.value)); }} />
        </div>
        <button type="button" className="lk-btn" aria-label="One day on" disabled={n === last} onClick={() => move(n + 1)}><Arrow to="right" /></button>
      </div>
    </YouPage>
  );
}
