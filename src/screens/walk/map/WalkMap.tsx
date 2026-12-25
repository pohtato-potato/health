import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { fmt1, fmtDayLong, fmtDayMonth, fmtInt } from '../../../domain/format';
import { clearParam, go } from '../../../router';
import { createMap, LEVELS, type Level, type MapHandle, type Pick } from '../../../walk/map/draw';
import { KIND_WORDS, type PlaceKind } from '../../../walk/map/kinds';
import { CITY_LIST, STATE_KM, placeById, whenLine, type WalkDays } from '../../../walk/map/model';
import { Glyph } from './Bits';

/** How long the whole road takes to replay. */
const PLAY_MS = 12_000;

interface Chosen {
  kind: PlaceKind;
  name: string;
  line: string;
  reached: boolean;
  open?: () => void;
}

function chosen(pick: Pick, walk: WalkDays): Chosen | undefined {
  if (pick.type === 'state') {
    const km = STATE_KM.get(pick.id);
    const reached = km !== undefined && km <= walk.km;
    return { kind: 'border', name: pick.id, reached, line: km === undefined ? 'Not on this road' : reached && km > 0 ? `Walked into on ${whenLine(walk, km).replace('Passed ', '')}` : whenLine(walk, km) };
  }
  if (pick.type === 'place') {
    const p = placeById(pick.id);
    return p && { kind: p.kind, name: p.name, reached: p.km <= walk.km, line: `${KIND_WORDS[p.kind]} · ${whenLine(walk, p.km)}`, open: () => go('/stop', { id: p.id }) };
  }
  const c = CITY_LIST.find((x) => x.id === pick.id);
  if (!c) return undefined;
  const reached = c.km <= walk.km;
  return { kind: 'city', name: c.name, reached, line: whenLine(walk, c.km), open: reached && c.km > 0 ? () => go('/arrive', { c: c.name, ch: String(c.chapter) }) : undefined };
}

/**
 * The map with its three distances and the slider back through the days. `head` sits on top of the map on the Walk
 * page; `full` is the map's own page.
 */
export function WalkMap({ walk, usualKm, full = false, start = 'near', head, autoplay }: { walk: WalkDays; usualKm: number; full?: boolean; start?: Level; head?: ReactNode; autoplay?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapHandle>(null);
  const [level, setLevel] = useState<Level>(start);
  const [day, setDay] = useState<number | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [off, setOff] = useState(false);
  const [playing, setPlaying] = useState(false);
  const last = walk.dates.length - 1;
  // A day can leave the list only when the data is replaced under us.
  const shown = day === null || day >= last ? null : day;

  useLayoutEffect(() => {
    map.current = createMap(box.current!, { full, level: start }, { onPick: setPick, onLevel: setLevel, onOff: setOff });
    return () => map.current?.destroy();
    // The map is made once; what it shows arrives through update().
  }, []);
  useLayoutEffect(() => {
    map.current?.update({ walk, day: shown, pick, usualKm });
  }, [walk, shown, pick, usualKm, off]);

  const at = useRef(0);
  useEffect(() => {
    if (!playing) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // With less motion the days come in a few jumps.
    const step = calm ? Math.max(1, Math.ceil(last / 12)) : Math.max(1, Math.ceil(last / (PLAY_MS / 50)));
    const timer = setInterval(() => {
      at.current = Math.min(last, at.current + step);
      setDay(at.current >= last ? null : at.current);
      if (at.current >= last) setPlaying(false);
    }, (PLAY_MS / Math.max(1, last)) * step);
    return () => clearInterval(timer);
  }, [playing, last]);

  const play = () => {
    if (playing) return setPlaying(false);
    at.current = shown ?? 0;
    setDay(at.current);
    setPick(null);
    setPlaying(true);
    setLevel('road');
    map.current?.go('road');
  };
  // Opened to replay the road: once, and coming back doesn't play it again.
  useEffect(() => {
    if (!autoplay || last < 1) return;
    clearParam('play');
    play();
  }, []);
  const show = (d: number) => {
    setPlaying(false);
    setDay(d >= last ? null : d);
  };

  const i = shown ?? last;
  const km = shown === null ? walk.km : walk.total[i];
  const date = shown === null ? `Today, ${fmtDayMonth(walk.today)}` : fmtDayLong(walk.dates[i]);
  const card = pick && chosen(pick, walk);
  const slid = { '--f': `${last ? (i / last) * 100 : 100}%` } as CSSProperties;

  return (
    <>
      <div ref={box} className={`wm${full ? ' full' : ''}${card ? ' picked' : ''}`} tabIndex={0} role="group" aria-label="Map. Drag or use the arrow keys to move it. Plus and minus zoom. The places are listed under Every place.">
        <svg className="wm-geo" role="img" aria-label="" />
        <div className="wm-halo" aria-hidden="true">
          <i />
        </div>
        <svg className="wm-top" aria-hidden="true" />
        {head}
        {off && (
          <button type="button" className="wk-btn wm-back" onClick={() => (setPick(null), map.current?.recentre())}>
            Back to me
          </button>
        )}
        <div className="wm-zoom">
          <button type="button" className="wk-btn" aria-label="Zoom in" onClick={() => map.current?.zoom(1.6)}>
            +
          </button>
          <button type="button" className="wk-btn" aria-label="Zoom out" onClick={() => map.current?.zoom(1 / 1.6)}>
            −
          </button>
        </div>
        <div className="wm-num">
          <div>
            <b className="big">{fmtInt(Math.round(km))}</b>
            <span>km from Delhi</span>
          </div>
          <div>
            {walk.logged[i] ? <b>{fmt1(walk.dayKm[i])}</b> : <b className="none">No steps</b>}
            <span>{walk.logged[i] ? 'km' : 'logged'} {shown === null ? 'today' : 'that day'}</span>
          </div>
        </div>
        {card && (
          <div className={`wm-card${card.reached ? ' on' : ''}`} role="status">
            <Glyph kind={card.kind} size={34} />
            <div>
              <b>{card.name}</b>
              <span>{card.line}</span>
            </div>
            <button type="button" className="wk-btn wm-x" aria-label="Close" onClick={() => (setPick(null), box.current?.focus({ preventScroll: true }))}>
              ×
            </button>
            {card.open && (
              <button type="button" className="wk-btn wm-open" onClick={card.open}>
                Open
              </button>
            )}
          </div>
        )}
      </div>
      <div className="wk-pick wm-levels" role="group" aria-label="How much of the map to show">
        {LEVELS.map(([l, name]) => (
          <button
            key={l}
            type="button"
            aria-pressed={level === l}
            onClick={() => {
              setLevel(l);
              setPick(null);
              map.current?.go(l);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {last > 0 && (
        <div className="wm-day">
          <div className="wm-dl">
            <label htmlFor="wm-range">Any day</label>
            <b>{date}</b>
          </div>
          <div className="wm-dr">
            <button type="button" className="wk-btn" onClick={play}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <input id="wm-range" type="range" min={0} max={last} value={i} style={slid} aria-valuetext={`${date}, ${fmtInt(Math.round(km))} km from Delhi`} onChange={(e) => show(Number(e.target.value))} />
          </div>
          {shown !== null && (
            <button type="button" className="wk-btn wm-today" onClick={() => (show(last), map.current?.go(level))}>
              Back to today
            </button>
          )}
        </div>
      )}
    </>
  );
}
