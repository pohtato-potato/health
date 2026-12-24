import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { daysBetween, parseDay } from '../domain/dates';
import { fmt1, fmtDayMonth, fmtInt } from '../domain/format';
import { PLACE_COUNT, statesReached } from '../domain/walk';
import { changePlace } from '../db/actions';
import { db } from '../db/db';
import { useAllDays, useDay, useSettings, useToday } from '../db/hooks';
import { go, openSheet } from '../router';
import { routeById } from '../walk/catalogue';
import { STRETCHES } from '../walk/content';
import type { Stretch } from '../walk/content/types';
import { usualAndBig, whereLine, whereNow } from '../walk/page';
import { stretchAt, stretchEndToShow } from '../walk/road';
import { routeKm, runState, stepsByDay } from '../walk/runs';
import { KIND_WORDS } from '../walk/map/kinds';
import { PLACES, chapterProgress, inDays, kmAhead, lastSeven, nextCity, nextPlace, passedOn, stateAt, walkDays, whenLine } from '../walk/map/model';
import { warmArt } from '../art/warm';
import { nextRegionAhead, walkWarmIds } from '../walk/art/plates';
import { regionAt } from '../domain/regions';
import { Sheet } from '../ui/Sheet';
import { journeyStart } from '../domain/journeyClock';
import { HabitLine } from './football/HabitLine';
import { NewsBannerView } from './walk/NewsBanner';
import { PlaceStatusRow } from './walk/PlaceStatusRow';
import { StretchEndView } from './walk/StretchEndView';
import { useRoadNews } from './walk/useRoadNews';
import { Bar, Chevron, Glyph, Section } from './walk/map/Bits';
import { WalkMap } from './walk/map/WalkMap';
import './walk/map/walk-map.css';
import './walk/map/walk-pages.css';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The Walk tab: the map leads, then what's next, the last seven days, what's behind you and the whole road. */
export function WalkTab() {
  const today = useToday();
  const days = useAllDays();
  const settings = useSettings();
  const day = useDay(today);
  const runs = useLiveQuery(() => db.routes.toArray(), []);
  const seenStretches = useLiveQuery(async () => new Set((await db.seen.where('id').startsWith('walk-stretch:').toArray()).map((s) => s.id)), []);
  const [showing, setShowing] = useState<{ done: Stretch; next?: Stretch }>();
  const news = useRoadNews();
  const walk = useMemo(() => (days && settings ? walkDays(days, journeyStart(settings, days), today) : undefined), [days, settings, today]);
  const end = days && seenStretches ? stretchEndToShow(stepsByDay(days), STRETCHES, seenStretches) : undefined;
  useEffect(() => {
    if (!end?.show) return;
    setShowing({ done: end.show, next: end.next });
    void db.seen.bulkPut(end.markSeen.map((id) => ({ id, at: Date.now() })));
    // Only a newly ended stretch matters here.
  }, [end?.show?.id]);
  // Keep today's plates offline once the walk's distance is known; the result is ignored.
  const loaded = !!walk;
  useEffect(() => {
    if (walk) void warmArt(walkWarmIds(regionAt(walk.km), nextRegionAhead(walk.km)));
    // Once, when the days first load.
  }, [loaded]);
  if (!walk || !days || !settings) return <div className="page" />;

  const km = walk.km;
  const steps = stepsByDay(days);
  const { usualKm } = usualAndBig(days, today);
  const stretch = stretchAt(km, STRETCHES);
  const place = nextPlace(km);
  const city = nextCity(km);
  const next = place ?? city;
  const reachedToday = PLACES.filter((p) => p.km <= km && passedOn(walk, p.km) === today && daysBetween(walk.dates[0], today) > 0).at(-1);
  const week = lastSeven(walk);
  const most = Math.max(1, ...week.map((d) => d.km));
  const behind = PLACES.filter((p) => p.km <= km).slice(-3).reverse();
  const chapters = chapterProgress(km);
  const going = (runs ?? []).flatMap((run) => {
    const def = routeById(run.id);
    if (!def) return [];
    const at = routeKm(run, def, steps);
    const state = runState(run, def, at);
    return state === 'finished' ? [] : [{ run, def, km: at, state }];
  });

  return (
    <div className="page wkp">
      <WalkMap
        walk={walk}
        usualKm={usualKm}
        head={
          <div className="wm-hd">
            <div>
              <h1>Walk</h1>
              <p>
                {stretch?.name ?? whereLine(whereNow(km))}, {stateAt(km)}
              </p>
            </div>
            <button type="button" className="wk-btn" onClick={() => go('/map')}>
              Map
            </button>
          </div>
        }
      />

      {reachedToday && (
        <button type="button" className="wk-next" onClick={() => go('/arrive', { p: reachedToday.id })}>
          <Glyph kind={reachedToday.kind} size={54} />
          <span>
            <small>Reached today</small>
            <b>{reachedToday.name}</b>
          </span>
          <Chevron />
        </button>
      )}
      {next && (
        <button type="button" className="wk-next" onClick={() => (place ? go('/stop', { id: place.id }) : go('/places'))}>
          <Glyph kind={place?.kind ?? 'city'} size={54} />
          <span>
            <small>Next, {fmtInt(kmAhead(km, next.km))} km on</small>
            <b>{next.name}</b>
            <small>
              {next.km - km <= usualKm ? 'A usual day gets you there tomorrow.' : `You should reach it ${inDays(next.km - km, usualKm)}.`}
              {place && city && ` ${city.name} is ${fmtInt(kmAhead(km, city.km))} km on.`}
            </small>
          </span>
          <Chevron />
        </button>
      )}

      <div className="wk-pad">
        {news?.banner && <NewsBannerView banner={news.banner} kmById={news.kmById} onOpen={news.open} onDismiss={news.dismiss} />}
        <button type="button" className="wk-btn main wide" onClick={() => openSheet('steps')}>
          {steps.has(today) ? 'Change today’s steps' : 'Log today’s steps'}
        </button>
        {!!day?.cardioSteps && <p className="wk-small">{fmtInt(day.cardioSteps)} steps from the treadmill today.</p>}
        <PlaceStatusRow settings={settings} today={today} day={day} onPlace={(id) => void changePlace(today, id)} />
      </div>

      <Section title="Last seven days" tone="good" aside={<span>{fmtInt(week.reduce((n, d) => n + d.km, 0))} km</span>}>
        <ol className="wk-days">
          {week.map((d) => (
            <li key={d.date} className={d.date === today ? 'now' : ''} aria-label={`${fmtDayMonth(d.date)}, ${fmt1(d.km)} km`}>
              <b>{d.km < 10 ? fmt1(d.km) : fmtInt(d.km)}</b>
              <i style={{ height: Math.max(4, (d.km / most) * 96) }} />
              <span>{d.date === today ? 'Now' : WEEKDAYS[parseDay(d.date).getDay()]}</span>
            </li>
          ))}
        </ol>
        <p className="wk-note">A usual day is {fmt1(usualKm)} km.</p>
      </Section>

      <Section
        title="Behind you"
        tone="warm"
        aside={
          <button type="button" className="wk-btn" onClick={() => go('/places')}>
            Every place
          </button>
        }
      >
        {behind.length === 0 && <p>{km > 0 ? 'Your first place is still ahead.' : "Log today's steps and you'll set off from Delhi."}</p>}
        {behind.map((p) => (
          <button key={p.id} type="button" className="wk-line" onClick={() => go('/stop', { id: p.id })}>
            <Glyph kind={p.kind} size={34} />
            <span>
              {p.name}
              <small>
                {KIND_WORDS[p.kind]} · {whenLine(walk, p.km)}
              </small>
            </span>
            <Chevron />
          </button>
        ))}
      </Section>

      <Section title="The whole road" tone="sky">
        {chapters.map((c) => (
          <div key={c.name} className="wk-chapter">
            <b>{c.name}</b>
            <small>
              {c.done >= 1
                ? `All ${fmtInt(c.end - c.start)} km walked`
                : c.done > 0
                  ? `${fmtInt(km - c.start)} of ${fmtInt(c.end - c.start)} km. At your pace, ${inDays(c.end - km, usualKm)}`
                  : `${fmtInt(c.end - c.start)} km, after that`}
            </small>
            <Bar done={c.done} />
          </div>
        ))}
        <p className="wk-note">
          {statesReached(km).length} of {PLACE_COUNT} states and territories walked into.
        </p>
        <div className="wk-pad" style={{ padding: '12px 0 0' }}>
          <button type="button" className="wk-btn wide" onClick={() => go('/map', { v: 'india' })}>
            See it on the map
          </button>
          <button type="button" className="wk-btn wide" onClick={() => go('/road')}>
            The road so far
          </button>
        </div>
      </Section>

      <Section
        title={going.length > 1 ? 'Other walks' : 'Another walk'}
        tone="peach"
        aside={
          <button type="button" className="wk-btn" onClick={() => go('/routes')}>
            Choose
          </button>
        }
      >
        {going.length === 0 && <p>Your steps can count on a second road as well.</p>}
        {going.map((g) => (
          <button key={g.run.id} type="button" className="wk-walk" onClick={() => go('/route', { id: g.run.id })}>
            <h3>{g.def.name}</h3>
            <span className="wk-small">
              {fmtInt(g.km)} of {fmtInt(g.def.km)} km{g.state === 'set down' ? '. Set down' : ''}
              {g.run.target && g.run.target >= today ? `. Aiming for ${fmtDayMonth(g.run.target)}` : ''}
            </span>
            <Bar done={g.km / g.def.km} />
          </button>
        ))}
      </Section>

      <div className="wk-pad">
        <HabitLine axis="Pace" />
      </div>

      {showing && (
        <Sheet onClose={() => setShowing(undefined)}>
          <StretchEndView
            done={showing.done}
            next={showing.next}
            onRead={() => {
              setShowing(undefined);
              if (showing.next) go('/stretch', { id: showing.next.id });
            }}
            onClose={() => setShowing(undefined)}
          />
        </Sheet>
      )}
    </div>
  );
}
