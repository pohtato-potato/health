import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../../../db/db';
import { useAllDays, useToday } from '../../../db/hooks';
import { joinRoute, pickRouteUp, setRouteDown } from '../../../db/walkRoutes';
import { fmtInt } from '../../../domain/format';
import { go } from '../../../router';
import { useToast } from '../../../ui/Toasts';
import { CATALOGUE, kindOf, type RouteDef } from '../../../walk/catalogue';
import { inDays } from '../../../walk/map/model';
import { usualAndBig } from '../../../walk/page';
import { placesFree, routeKm, runState, stepsByDay } from '../../../walk/runs';
import { TAKEN } from '../Shelf';
import { Bar, Head } from './Bits';
import './walk-map.css';

const LENGTHS = [
  ['short', 'Under 270 km', 0, 270],
  ['middle', '270 to 1,000 km', 270, 1000],
  ['long', 'Over 1,000 km', 1000, Infinity],
] as const;
type Length = (typeof LENGTHS)[number][0];

/** Other walks, at #/routes: the same steps can count on two challenges and two expeditions at once. */
export function WalksPage() {
  const today = useToday();
  const days = useAllDays();
  const runs = useLiveQuery(() => db.routes.toArray(), []);
  const toast = useToast();
  const [length, setLength] = useState<Length>('middle');
  if (!days || !runs) return <div className="page" />;
  const steps = stepsByDay(days);
  const usual = usualAndBig(days, today).usualKm;
  const run = (d: RouteDef) => runs.find((r) => r.id === d.id);
  const kmById = new Map(CATALOGUE.flatMap((d) => (run(d) ? [[d.id, routeKm(run(d)!, d, steps)] as const] : [])));
  const free = placesFree(runs, kmById);
  const [, , from, to] = LENGTHS.find((l) => l[0] === length)!;
  const shown = CATALOGUE.filter((d) => (d.ready || run(d)) && d.km >= from && d.km < to).sort((a, b) => a.km - b.km);
  const longest = Math.max(1, ...shown.map((d) => d.km));

  const start = async (d: RouteDef) => {
    const r = await joinRoute(d.id, today);
    if (r === 'joined') go('/join', { id: d.id });
    else if (r === 'no place') toast({ text: TAKEN[kindOf(d)] });
    else go('/route', { id: d.id });
  };
  const pickUp = async (d: RouteDef) => {
    if ((await pickRouteUp(d.id, today)) === 'no place') toast({ text: TAKEN[kindOf(d)] });
  };

  return (
    <div className="page wkp">
      <Head title="Other walks" sub="Your steps count here too" />
      <div className="wk-pick" role="group" aria-label="How long">
        {LENGTHS.map(([k, name]) => (
          <button key={k} type="button" aria-pressed={k === length} onClick={() => setLength(k)}>
            {name}
          </button>
        ))}
      </div>
      <div className="wk-sec wk-walks">
        <p className="wk-small">
          Free now: {free.challenge} challenge and {free.expedition} expedition {free.expedition === 1 ? 'place' : 'places'}.
        </p>
        {shown.map((d) => {
          const r = run(d);
          const km = kmById.get(d.id) ?? 0;
          const state = r && runState(r, d, km);
          return (
            <article key={d.id}>
              <i className="wk-rule" aria-hidden="true" style={{ width: `${Math.max(6, (d.km / longest) * 100)}%` }} />
              <h3>{d.name}</h3>
              <span className="wk-small">
                {fmtInt(d.km)} km, {d.era}. {r ? `${fmtInt(km)} km walked` : inDays(d.km, usual).replace('in about', 'About') + ' at your pace'}
              </span>
              <p>{d.hook}</p>
              {r && <Bar done={km / d.km} />}
              <div className="wk-row">
                {state === 'walking' && <b className="wk-going">Walking now</b>}
                {state === 'set down' && <b className="wk-going">Set down</b>}
                {state === 'finished' && <b className="wk-going">Finished</b>}
                {!r && (
                  <button type="button" className="wk-btn" onClick={() => void start(d)}>
                    Start this walk
                  </button>
                )}
                {state === 'set down' && (
                  <button type="button" className="wk-btn" onClick={() => void pickUp(d)}>
                    Pick up
                  </button>
                )}
                {state === 'walking' && (
                  <button type="button" className="wk-btn" onClick={() => void setRouteDown(d.id, today)}>
                    Set down
                  </button>
                )}
                <button type="button" className="wk-btn" aria-label={`About ${d.name}`} onClick={() => go('/route', { id: d.id })}>
                  About it
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
