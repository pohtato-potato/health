import { useEffect, useMemo, useRef } from 'react';
import { useAllDays, useSettings, useToday } from '../../../db/hooks';
import { go } from '../../../router';
import { useToast } from '../../../ui/Toasts';
import { fmtInt } from '../../../domain/format';
import { KIND_WORDS, type PlaceKind } from '../../../walk/map/kinds';
import { CITY_LIST, PLACES, walkDays, whenLine } from '../../../walk/map/model';
import { journeyStart } from '../../../domain/journeyClock';
import { Glyph, Head } from './Bits';
import './walk-map.css';

/** Row height, which the drawn road beside the list is measured in. */
const ROW = 88;
const x = (i: number) => 46 + 17 * Math.sin(i * 1.15 + 0.4);

interface Row {
  key: string;
  kind: PlaceKind;
  name: string;
  km: number;
  open: () => void;
}

/** Every place on the road, at #/places: the page itself is the road, Delhi at the top. */
export function PlacesPage() {
  const today = useToday();
  const days = useAllDays();
  const settings = useSettings();
  const toast = useToast();
  const here = useRef<HTMLDivElement>(null);
  const walk = useMemo(() => (days && settings ? walkDays(days, journeyStart(settings, days), today) : undefined), [days, settings, today]);
  const ready = !!walk;
  useEffect(() => {
    here.current?.scrollIntoView({ block: 'center' });
  }, [ready]);
  if (!walk) return <div className="page" />;

  const km = walk.km;
  const rows: Row[] = [
    ...PLACES.map((p) => ({ key: p.id, kind: p.kind, name: p.name, km: p.km, open: () => go('/stop', { id: p.id }) })),
    ...CITY_LIST.map((c) => ({
      key: c.id,
      kind: 'city' as const,
      name: c.name,
      km: c.km,
      open: () => (c.km > 0 && c.km <= km ? go('/arrive', { c: c.name, ch: String(c.chapter) }) : toast({ text: `${c.name}, ${fmtInt(c.km)} km from Delhi.` })),
    })),
  ].sort((a, b) => a.km - b.km || Number(b.kind === 'city') - Number(a.kind === 'city'));
  const ahead = rows.findIndex((r) => r.km > km);
  const at = ahead < 0 ? rows.length : ahead;
  const height = rows.length * ROW;
  let d = `M${x(-0.5).toFixed(1)} 0`;
  for (let y = 8; y <= height; y += 8) d += `L${x(y / ROW - 0.5).toFixed(1)} ${y}`;
  const hereY = at * ROW;

  return (
    <div className="page wkp">
      <Head title="Every place" sub="Delhi at the top, then on down the road" />
      <div className="wk-thread" style={{ height }}>
        <ol>
          {rows.map((r) => (
            <li key={r.key} className={`${r.km <= km ? 'on' : ''}${r.kind === 'city' ? ' city' : ''}`}>
              <button type="button" onClick={r.open}>
                <Glyph kind={r.kind} />
                <span>
                  <b>{r.name}</b>
                  <small>
                    {KIND_WORDS[r.kind]} · {whenLine(walk, r.km)}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <svg width="100" height={height} viewBox={`0 0 100 ${height}`} aria-hidden="true">
          <defs>
            <clipPath id="wk-walked">
              <rect width="100" height={hereY} />
            </clipPath>
          </defs>
          <path d={d} className="ta" />
          <g clipPath="url(#wk-walked)">
            <path d={d} className="tg gl" />
            <path d={d} className="tg" />
          </g>
          {rows.map((r, i) => (
            <circle key={r.key} cx={x(i).toFixed(1)} cy={i * ROW + ROW / 2} r={r.kind === 'city' ? 10 : 7} className={`tn${r.km <= km ? ' on' : ''}`} />
          ))}
        </svg>
        <div ref={here} className="wk-here" style={{ left: x(hereY / ROW - 0.5), top: hereY }}>
          <i />
          <span>You</span>
        </div>
      </div>
    </div>
  );
}
