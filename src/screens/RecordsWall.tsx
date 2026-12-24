import { fmtDayMonth, fmtInt } from '../domain/format';
import { fmtKg, nextLoad } from '../domain/loads';
import { allExercises, realSets, topOfRange, type ExerciseDef } from '../domain/plan';
import { medalsFor, type Medal } from '../domain/records';
import { strengthForecast } from '../domain/strengthForecast';
import { useAllSets, useSettings } from '../db/hooks';
import { INK, Ln, Loading, tint, YouPage } from './you/kit';

const PLACE: Record<Medal, string> = { gold: 'Best', silver: 'Second', bronze: 'Third' };

/** Every exercise's three best sets, by clean reps times load. */
export function RecordsWall() {
  const settings = useSettings();
  const sets = useAllSets();
  if (!settings || !sets) return <Loading />;
  const eq = settings.equipment;
  /** The next weight step at the top of the range: what the forecast aims for. */
  const forecastTarget = (ex: ExerciseDef, kg: number | null) => {
    if (kg === null || (ex.load !== 'pair' && ex.load !== 'single')) return undefined;
    const next = nextLoad(eq, ex.load, kg).next;
    const reps = topOfRange(ex);
    return next !== undefined && reps !== undefined ? { kg: next, reps } : undefined;
  };
  const rows = (settings.plan ? allExercises(settings.plan) : [])
    .map((ex) => ({ ex, medals: medalsFor(ex, sets) }))
    .filter((r) => r.medals.length)
    .sort((a, b) => b.medals[0].score - a.medals[0].score);
  const count = realSets(sets).filter((x) => x.mark === '!!').length;

  return (
    <YouPage title="Personal records" sub={count ? `${fmtInt(count)} record${count === 1 ? '' : 's'} set` : 'Your three best for every lift'} parent="/weeks">
      <div className="lk-pad">
        {rows.length === 0 && <p className="yo-p">Records appear after your first sessions.</p>}
        {rows.map(({ ex, medals }, i) => {
          const [best, ...rest] = medals;
          const target = forecastTarget(ex, best.loadKg);
          const f = target ? strengthForecast(ex, sets, target) : undefined;
          return (
            <div key={ex.id} className="yo-trk" style={tint(INK.gold)}>
              <h3>{ex.name}</h3>
              <b className="lit" style={{ fontSize: i ? 40 : 56 }}>{best.loadKg !== null ? `${fmtKg(best.loadKg)} kg × ` : ''}{best.reps}</b>
              <small>{PLACE[best.medal]}, {fmtDayMonth(best.date)}{best.clean < best.reps ? `, ${best.clean} clean` : ''}</small>
              {rest.map((m) => <Ln key={m.medal} name={PLACE[m.medal]} sub={fmtDayMonth(m.date)} value={`${m.loadKg !== null ? `${fmtKg(m.loadKg)} kg × ` : ''}${m.reps}`} />)}
              {f?.date && target && <small>Next: {fmtKg(target.kg)} kg × {target.reps}, around {fmtDayMonth(f.date)}</small>}
            </div>
          );
        })}
      </div>
    </YouPage>
  );
}
