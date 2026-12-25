/** Momentum and eras: how steadily the habits have been kept, and the stretches between changes of target. */
import { useMemo, useState } from 'react';
import { fmtDayMonth, fmtInt } from '../../domain/format';
import { momentumChange, momentumNeeds, momentumOn, momentumReasons, momentumSeries, trendRows } from '../../domain/momentum';
import { eras, meanBetween, roman, seriesOf } from '../../domain/youStats';
import { Field, HUE } from '../../look/Page';
import { useYou } from './data';
import { EraForm } from './EraForm';
import { GlowLine, INK, Ln, Loading, Roman, YouPage } from './kit';
import { daysBetween } from '../../domain/dates';
import { useRoute } from '../../router';

const AREA = { steps: 'Steps', protein: 'Protein', sleep: 'Sleep', training: 'Training' } as const;
const AREA_INK = { steps: INK.steps, protein: INK.protein, sleep: INK.sleep, training: INK.sets } as const;

export function MomentumPage() {
  const you = useYou();
  const m = useMemo(() => you && ({
    score: momentumOn(you.today, you),
    series: momentumSeries(you.today, you),
    change: momentumChange(you.today, you),
    needs: momentumNeeds(you.today, you),
    reasons: momentumReasons(you.today, you),
    trends: trendRows(you.today, you),
  }), [you]);
  /** The era being started ('new') or changed (its id). */
  const [editing, setEditing] = useState<string>();
  const { params } = useRoute();
  const [all, setAll] = useState(params.get('all') === '1');
  if (!you || !m) return <Loading />;
  const steps = seriesOf('steps', you);
  const list = eras(you.settings, you.start, you.today).reverse();
  const mine = you.settings.myEras ?? [];
  const ahead = mine.filter((e) => e.from > you.today);
  const now = list.find((e) => e.current) ?? list[0];
  const worked = (from: string, to: string) => you.sessions.filter((s) => s.status === 'done' && s.date >= from && s.date <= to).length;
  const nowSteps = meanBetween(steps, now.from, now.to);
  return (
    <YouPage title="Momentum and era">
      <Field name="Momentum" hue={HUE.mom}>
        {m.score === undefined ? (
          <p className="yo-p">{m.needs} more logged day{m.needs === 1 ? '' : 's'} and it starts, from food, steps, sleep and training.</p>
        ) : (
          <>
            <div className="yo-score">
              <b className="big lit" style={{ '--c': INK.momentum } as React.CSSProperties}>{m.score}<span className="yo-of">of 100</span></b>
              <p>A score for how steadily you have kept your habits. Higher is steadier.{m.change === undefined ? '' : m.change === 0 ? ' Level over four weeks.' : ` ${m.change > 0 ? 'Up' : 'Down'} ${Math.abs(m.change)} in four weeks.`}</p>
            </div>
            <GlowLine values={m.series} span={20} label={`Momentum over the last four weeks, now ${m.score}`} />
          </>
        )}
        {m.reasons.map((r) => <Ln key={r.area} name={<span className="yo-soft">{r.line}</span>} value={r.points === undefined ? undefined : <span style={{ color: AREA_INK[r.area] }}>{r.points > 0 ? '+' : '−'}{Math.abs(r.points)}</span>} />)}
        {m.trends.map((r) => <Ln key={r.area} name={AREA[r.area]} sub={`${r.now}${r.was === undefined ? '' : `, was ${r.was}`}`} value={<span style={{ color: AREA_INK[r.area] }}>{r.word}</span>} />)}
        <p className="yo-p yo-soft">Weight and calories never enter it.</p>
      </Field>
      <Field name="Current era" hue={HUE.era} end={<button type="button" className="lk-btn" aria-expanded={all} onClick={() => setAll(!all)}>All eras</button>}>
        <div className="yo-era">
          <Roman>{roman(now.n)}</Roman>
          <span><h3>{now.name}</h3><small>{fmtDayMonth(now.from)} to now</small></span>
        </div>
        <div className="yo-trio">
          <div><b className={nowSteps === undefined ? 'none' : undefined}>{nowSteps === undefined ? 'Not logged' : fmtInt(Math.round(nowSteps))}</b>steps a day</div>
          <div><b>{daysBetween(now.from, you.today) + 1}</b>{daysBetween(now.from, you.today) === 0 ? 'day' : 'days'}</div>
          <div><b>{worked(now.from, you.today)}</b>{worked(now.from, you.today) === 1 ? 'workout' : 'workouts'}</div>
        </div>
      </Field>
      {all && <Field name="All eras" hue={HUE.era}>
        <p className="yo-p yo-soft">A new era starts when your targets change, or when you start one.</p>
        {list.map((e) => {
          const avg = meanBetween(steps, e.from, e.to);
          const workouts = worked(e.from, e.to);
          return (
            <div key={e.n} className="lk-ln">
              <b className="yo-rom sm" style={{ '--c': INK.era } as React.CSSProperties}>{roman(e.n)}</b>
              <span style={{ flex: 1, minWidth: 0 }}>
                {e.name}
                <small>{fmtDayMonth(e.from)} to {e.current ? 'now' : fmtDayMonth(e.to)}</small>
                <small>{avg === undefined ? 'Steps not logged' : `${fmtInt(Math.round(avg))} steps a day`}{workouts > 0 && `, ${workouts} workout${workouts === 1 ? '' : 's'}`}</small>
              </span>
              {e.id && <button type="button" className="lk-btn" aria-label={`Change ${e.name}`} onClick={() => setEditing(e.id)}>Change</button>}
            </div>
          );
        })}
        {ahead.map((e) => <Ln key={e.id} name={e.name} sub={`Starts ${fmtDayMonth(e.from)}`} value="Change" label={`Change ${e.name}`} onClick={() => setEditing(e.id)} />)}
        {editing
          ? <EraForm key={editing} era={mine.find((e) => e.id === editing)} today={you.today} onDone={() => setEditing(undefined)} />
          : <button type="button" className="lk-btn wide" onClick={() => setEditing('new')}>Start a new era</button>}
      </Field>}
    </YouPage>
  );
}
