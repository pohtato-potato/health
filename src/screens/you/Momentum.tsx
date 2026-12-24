/** Momentum and eras: how steadily the habits have been kept, and the stretches between changes of target. */
import { useMemo, useState } from 'react';
import { fmtDayMonth, fmtInt } from '../../domain/format';
import { momentumChange, momentumNeeds, momentumOn, momentumReasons, momentumSeries, trendRows } from '../../domain/momentum';
import { eras, meanBetween, roman, seriesOf } from '../../domain/youStats';
import { Field, HUE } from '../../look/Page';
import { useYou } from './data';
import { EraForm } from './EraForm';
import { INK, Line, Ln, Loading, YouPage } from './kit';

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
  if (!you || !m) return <Loading />;
  const steps = seriesOf('steps', you);
  const list = eras(you.settings, you.start, you.today).reverse();
  const mine = you.settings.myEras ?? [];
  const ahead = mine.filter((e) => e.from > you.today);
  return (
    <YouPage title="Momentum and eras">
      <Field name="Momentum" hue={HUE.mom}>
        {m.score === undefined ? (
          <p className="yo-p">{m.needs} more logged day{m.needs === 1 ? '' : 's'} and it starts, from food, steps, sleep and training.</p>
        ) : (
          <>
            <b className="big lit" style={{ '--c': INK.momentum, fontSize: 84 } as React.CSSProperties}>{m.score}</b>
            <p className="yo-p">Out of 100: how steadily you have kept your habits. Higher is steadier.{m.change === undefined ? '' : m.change === 0 ? ' Level over four weeks.' : ` ${m.change > 0 ? 'Up' : 'Down'} ${Math.abs(m.change)} in four weeks.`}</p>
            <Line values={m.series} span={20} colour={INK.momentum} label={`Momentum over the last four weeks, now ${m.score}`} />
          </>
        )}
        {m.reasons.map((r) => <Ln key={r.area} name={<span className="yo-soft">{r.line}</span>} value={r.points === undefined ? undefined : <span style={{ color: AREA_INK[r.area] }}>{r.points > 0 ? '+' : '−'}{Math.abs(r.points)}</span>} />)}
        {m.trends.map((r) => <Ln key={r.area} name={AREA[r.area]} sub={`${r.now}${r.was === undefined ? '' : `, was ${r.was}`}`} value={<span style={{ color: AREA_INK[r.area] }}>{r.word}</span>} />)}
        <p className="yo-p yo-soft">Weight and calories never enter it.</p>
      </Field>
      <Field name="Eras" hue={HUE.era}>
        <p className="yo-p yo-soft">A new era starts when your targets change, or when you start one.</p>
        {list.map((e) => {
          const avg = meanBetween(steps, e.from, e.to);
          const workouts = you.sessions.filter((s) => s.status === 'done' && s.date >= e.from && s.date <= e.to).length;
          return (
            <div key={e.n} className="lk-ln">
              <b className="yo-val" style={{ '--c': INK.era, fontSize: 40, textAlign: 'left', width: 56, flex: '0 0 56px' } as React.CSSProperties}>{roman(e.n)}</b>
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
      </Field>
    </YouPage>
  );
}
