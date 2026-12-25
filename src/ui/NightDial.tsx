import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { sleepMinutes } from '../domain/rings';

const DAY = 1440;
const SIZE = 300;
const C = SIZE / 2;
const R = 104;

/** Degrees round the dial for a time of day, midnight at the top, clockwise. */
export const dialAngle = (m: number) => (((m % DAY) + DAY) % DAY) / DAY * 360;
/** The time (five-minute steps) under a point on the dial. */
export function minutesAt(x: number, y: number, cx: number, cy: number): number {
  const deg = ((Math.atan2(x - cx, -(y - cy)) * 180) / Math.PI + 360) % 360;
  return (Math.round((deg / 360) * DAY / 5) * 5) % DAY;
}
/** A time moved by some minutes, wrapping round midnight. */
export const nudge = (m: number, by: number) => (((m + by) % DAY) + DAY) % DAY;

export function clock(m: number): string {
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

type End = 'asleep' | 'woke';

const hm = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
const xy = (m: number, r = R) => {
  const t = (dialAngle(m) * Math.PI) / 180;
  return { x: C + r * Math.sin(t), y: C - r * Math.cos(t) };
};
/** The arc clockwise from one time of day to another. */
const arc = (a: number, b: number) => {
  const from = xy(a), to = xy(b);
  return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}A${R} ${R} 0 ${sleepMinutes(a, b) > DAY / 2 ? 1 : 0} 1 ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
};
/** How tonight sits against the usual night, in words. */
export function compareSleep(len: number, usual: number | undefined): string {
  if (usual === undefined) return 'Your first night here';
  const d = len - usual;
  if (Math.abs(d) < 8) return 'About your usual';
  const n = Math.abs(d);
  return `${n >= 60 ? hm(n) : `${n} min`} ${d > 0 ? 'more' : 'less'} than usual`;
}

/**
 * The night (board 5 morning): the whole day on a ring, the moon where sleep began and the sun where it ended.
 * Drag either, or drag the night itself to slide it. An unset night sits faint at last night's times until it is
 * touched or called right: nothing is saved unless it is set.
 */
export function NightDial({ asleep, woke, hintAsleep, hintWoke, usual, onAsleep, onWoke }: { asleep?: number; woke?: number; hintAsleep: number; hintWoke: number; usual?: number; onAsleep: (m: number) => void; onWoke: (m: number) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<End | 'both' | null>(null);
  const grab = useRef(0);
  const shown = { asleep: asleep ?? hintAsleep, woke: woke ?? hintWoke };
  const set = { asleep: onAsleep, woke: onWoke };
  const len = sleepMinutes(shown.asleep, shown.woke);
  const both = asleep !== undefined && woke !== undefined;

  const under = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return minutesAt(((e.clientX - r.left) * SIZE) / r.width, ((e.clientY - r.top) * SIZE) / r.height, C, C);
  };
  const take = (what: End | 'both') => (e: PointerEvent) => {
    if (!svg.current) return;
    svg.current.setPointerCapture(e.pointerId);
    grab.current = nudge(under(e), -shown.asleep);
    setDrag(what);
  };
  const move = (e: PointerEvent) => {
    if (!drag || !svg.current) return;
    if (drag !== 'both') return set[drag](under(e));
    const from = nudge(under(e), -grab.current);
    if (from === shown.asleep) return;
    onAsleep(from);
    onWoke(nudge(from, len));
  };
  const key = (end: End) => (e: KeyboardEvent) => {
    const by = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 60, PageDown: -60 }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    set[end](nudge(shown[end], by));
  };

  const handle = (end: End, label: string, value: number | undefined) => {
    const p = xy(shown[end]);
    return (
      <g
        className={`nd-h nd-${end}${value === undefined ? ' unset' : ''}`}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={DAY - 5}
        aria-valuenow={shown[end]}
        aria-valuetext={value === undefined ? 'not set' : clock(value)}
        onKeyDown={key(end)}
        onPointerDown={take(end)}
      >
        <circle cx={p.x} cy={p.y} r={26} className="nd-hbg" />
        <g transform={`translate(${p.x - 13} ${p.y - 13}) scale(1.3)`} className="nd-icon">
          {end === 'asleep' ? <path d="M15.5 13.5A7 7 0 118 4a5.6 5.6 0 007.5 9.5z" /> : (
            <>
              <circle cx="10" cy="10" r="3.8" />
              <path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6L16 16M16 4l-1.4 1.4M5.4 14.6L4 16" fill="none" />
            </>
          )}
        </g>
      </g>
    );
  };

  const time = (end: End, label: string, value: number | undefined) => (
    <div className={`nd-time nd-t-${end}`}>
      <span className="nd-tl">{label}</span><b className="tn">{value === undefined ? '—' : clock(value)}</b>
      <button type="button" aria-label={`${label} 5 minutes earlier`} onClick={() => set[end](nudge(shown[end], -5))}>−</button>
      <button type="button" aria-label={`${label} 5 minutes later`} onClick={() => set[end](nudge(shown[end], 5))}>+</button>
    </div>
  );

  return (
    <div className="nd">
      <div className="nd-ring">
        <svg ref={svg} className={`nd-dial${drag ? ' dragging' : ''}`} viewBox={`0 0 ${SIZE} ${SIZE}`} onPointerMove={move} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
          <defs>
            <linearGradient id="nd-g" gradientUnits="userSpaceOnUse" x1="40" y1="60" x2="250" y2="250">
              <stop offset="0" stopColor="#8fa2ff" /><stop offset=".55" stopColor="#94cdff" /><stop offset="1" stopColor="#ffd59a" />
            </linearGradient>
          </defs>
          {Array.from({ length: 24 }, (_, h) => {
            const a = xy(h * 60, 86), b = xy(h * 60, h % 6 ? 80 : 74);
            return <line key={h} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={h % 6 ? 'nd-tick' : 'nd-tick major'} aria-hidden="true" />;
          })}
          {([['12 am', 150, 14], ['6 am', 295, 156], ['12 pm', 150, 298], ['6 pm', 5, 156]] as const).map(([t, x, y]) => <text key={t} x={x} y={y} className="nd-hr" textAnchor="middle" aria-hidden="true">{t}</text>)}
          <path d={arc(1080, 360)} className="nd-night" aria-hidden="true" />
          <path d={arc(360, 1080)} className="nd-day" aria-hidden="true" />
          <path d={arc(shown.asleep, shown.woke)} className={`nd-halo${both ? '' : ' unset'}`} aria-hidden="true" />
          <path d={arc(shown.asleep, shown.woke)} className={`nd-arc${both ? '' : ' unset'}`} onPointerDown={take('both')} aria-hidden="true" />
          {handle('asleep', 'Asleep', asleep)}
          {handle('woke', 'Awake', woke)}
        </svg>
        <div className="nd-mid">
          <b className="nd-len">{both ? hm(len) : '—'}</b>
          <span className="nd-lenl">{both ? compareSleep(len, usual) : 'asleep'}</span>
        </div>
      </div>
      <div className="nd-times">
        {time('asleep', 'Asleep', asleep)}
        {time('woke', 'Awake', woke)}
      </div>
    </div>
  );
}
