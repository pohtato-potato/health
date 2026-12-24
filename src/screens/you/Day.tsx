/** Any day: who you were on it. Everything here is worked out from what had been logged by then. */
import { useEffect, useState } from 'react';
import { addDays, daysBetween, weekStart, type DayKey } from '../../domain/dates';
import { firsts, milestones } from '../../domain/earned';
import { fmtDayShort, fmtDuration, fmtInt } from '../../domain/format';
import { momentumOn, momentumSeries } from '../../domain/momentum';
import { bodyChange, eras, meanBetween, roman, seriesOf, spanStats } from '../../domain/youStats';
import { Field, HUE } from '../../look/Page';
import { go, setParam, useRoute } from '../../router';
import { useSightings } from '../../db/hooks';
import { changeWords, ThenAndNow } from './ThenAndNow';
import { useYou } from './data';
import { Bars, Figures, INK, Line, Ln, Loading, tint, YouPage } from './kit';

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
  const lastOfMap = (m: Map<DayKey, number>) => [...upTo(m)].sort((a, b) => a[0].localeCompare(b[0])).pop()?.[1];
  const w = lastOfMap(seriesOf('weight', you));
  const t = lastOfMap(seriesOf('waist', you));
  const steps = meanBetween(seriesOf('steps', you), addDays(day, -6), day);
  const sleep = meanBetween(seriesOf('sleep', you), addDays(day, -6), day);
  const mom = momentumOn(day, you);
  const era = eras(you.settings, you.start, you.today).find((e) => day >= e.from && day <= e.to);
  const week = spanStats(you, weekStart(day), addDays(weekStart(day), 6));
  const happened = [...firsts({ days: you.days, sessions: you.sessions, sets: you.sets, sightings }), ...milestones({ days: you.days, sessions: you.sessions })]
    .filter((x) => x.date <= day).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const cell = (v: string | undefined, sub: string, colour: string) => (
    <div style={tint(colour)}><b className={v === undefined ? 'none' : undefined}>{v ?? 'Not logged'}</b><small>{sub}</small></div>
  );

  return (
    <YouPage title="Any day" end={<button type="button" className="lk-btn" onClick={() => { if (!playing && n >= last) move(0); setPlaying(!playing); }}>{playing ? 'Stop' : `Play all ${last + 1}`}</button>}>
      <div className="lk-pad" style={tint(INK.era)}>
        <small>You, on day</small>
        <b className="big lit" style={{ fontSize: 76 }}>{n + 1}</b>
        <h2>{fmtDayShort(day)}{day === you.today ? ', today' : ''}</h2>
        <div className="yo-anyn">
          {cell(w === undefined ? undefined : `${w.toFixed(1)} kg`, weight ? changeWords(weight.delta, { body: true, unit: 'kg', less: 'lighter', more: 'heavier' }) : 'weight', INK.weight)}
          {cell(t === undefined ? undefined : `${t.toFixed(1)} in`, waist ? changeWords(waist.delta, { body: true, unit: 'in', less: 'smaller', more: 'bigger' }) : 'waist', INK.waist)}
          {cell(steps === undefined ? undefined : fmtInt(Math.round(steps)), 'steps a day that week', INK.steps)}
          {cell(sleep === undefined ? undefined : fmtDuration(sleep), 'a night that week', INK.sleep)}
        </div>
      </div>
      <Field name="Momentum" hue={HUE.mom} end={mom === undefined ? undefined : <b className="yo-val" style={tint(INK.momentum)}>{mom} of 100</b>}>
        {mom === undefined ? <p className="yo-p">No score yet on this day.</p> : <Line values={momentumSeries(day, you)} h={90} span={20} colour={INK.momentum} label={`Momentum in the four weeks to ${fmtDayShort(day)}`} />}
      </Field>
      {era && <Field name={era.current ? 'Current era' : 'The era you were in'} hue={HUE.era}><Ln name={`${roman(era.n)}. ${era.name}`} sub={`Day ${daysBetween(era.from, day) + 1} of it`} onClick={() => go('/momentum')} /></Field>}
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
        <button type="button" className="lk-btn" aria-label="One day back" disabled={n === 0} onClick={() => move(n - 1)}>‹</button>
        <input type="range" min={0} max={last} value={n} aria-label="Day" aria-valuetext={`Day ${n + 1}, ${fmtDayShort(day)}`} onChange={(e) => { setPlaying(false); move(Number(e.target.value)); }} />
        <button type="button" className="lk-btn" aria-label="One day on" disabled={n === last} onClick={() => move(n + 1)}>›</button>
      </div>
    </YouPage>
  );
}
