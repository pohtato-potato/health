/** Pieces every page behind You shares (design board 5): the page shell, rows, pickers and charts. */
import { useId, type CSSProperties, type ReactNode } from 'react';
import { LookPage, PageTop } from '../../look/Page';
import type { Aim } from '../../look/Light';
import { back as goBack } from '../../router';
import './you.css';
import './pages.css';

export const YOU_AIM: Aim = { c: '#7fe3f5', d: '#8f7dff', at: [0.3, 0.32], sky: true };

/** A page behind You: its name, a way back, and the light. `parent` is where Back goes when opened directly. */
export function YouPage({ title, sub, parent = '/you', aim = YOU_AIM, end, children, className, onBack }: { title: ReactNode; sub?: ReactNode; parent?: string; aim?: Aim; end?: ReactNode; children: ReactNode; className?: string; onBack?: () => void }) {
  return (
    <LookPage aim={aim} className={`yo${className ? ` ${className}` : ''}`}>
      <PageTop title={title} sub={sub} back={onBack ?? (() => goBack(parent))} end={end} stick />
      {children}
    </LookPage>
  );
}

/** What a page shows while the phone's numbers load. */
export const Loading = () => <LookPage aim={YOU_AIM} className="yo">{null}</LookPage>;

const Chevron = () => (
  <svg className="yo-chev" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** A row: a name, a line under it, and either a value or an arrow when it opens something. */
export function Ln({ name, sub, value, onClick, label }: { name: ReactNode; sub?: ReactNode; value?: ReactNode; onClick?: () => void; label?: string }) {
  const body = (
    <>
      <span>{name}{sub && <small>{sub}</small>}</span>
      {value !== undefined && <b className="yo-val">{value}</b>}
      {onClick && <Chevron />}
    </>
  );
  return onClick ? <button type="button" className="lk-ln" onClick={onClick} aria-label={label}>{body}</button> : <div className="lk-ln">{body}</div>;
}

export function Pick<T extends string>({ items, value, onPick, label }: { items: [T, string][]; value: T; onPick: (v: T) => void; label: string }) {
  return (
    <div className="yo-pick" role="group" aria-label={label}>
      {items.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{t}</button>)}
    </div>
  );
}

/** Big figures side by side, two to a row. A figure with nothing logged says so. */
export function Figures({ items }: { items: { v: string | undefined; label: string; c: string }[] }) {
  return (
    <div className="yo-tot">
      {items.map((x) => (
        <div key={x.label}>
          <b style={{ color: x.v === undefined ? undefined : x.c }} className={x.v === undefined ? 'none' : undefined}>{x.v ?? 'Not logged'}</b>
          {x.label}
        </div>
      ))}
    </div>
  );
}

const W = 354;

/** One bar a day. A day with nothing logged is left empty, with a small mark on the floor; null is a gap. */
export function Bars({ values, h = 110, colour, colours, label, marks, floor }: { values: (number | undefined | null)[]; h?: number; colour: string; /** A colour for each bar, when the days fall into groups. */ colours?: (i: number) => string; label: string; marks?: number; floor?: number }) {
  const max = Math.max(1, floor ?? 0, ...values.map((v) => v ?? 0));
  const step = W / Math.max(1, values.length);
  return (
    <svg className="yo-chart" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={label}>
      {values.map((v, i) => v === null ? null : v === undefined
        ? <circle key={i} cx={(i + 0.5) * step} cy={h - 3} r="1.8" fill="#7b8c99" />
        : <rect key={i} x={i * step + step * 0.14} y={h - Math.max(3, (v / max) * (h - 6))} width={step * 0.72} height={Math.max(3, (v / max) * (h - 6))} rx={Math.min(5, step * 0.3)} fill={marks === i ? '#fffdf2' : colours ? colours(i) : colour} />)}
      {floor !== undefined && <path d={`M0 ${h - (floor / max) * (h - 6)}H${W}`} stroke="#fffdf2" strokeWidth="2.5" strokeDasharray="7 5" />}
    </svg>
  );
}

/** The wide glowing line, edge to edge, with a soft fill under it and a marker on the last day that has a value. */
export function GlowLine({ values, h = 120, colour = INK.momentum, label, span = 0 }: { values: (number | undefined | null)[]; h?: number; colour?: string; label: string; span?: number }) {
  const id = useId();
  const pts = values.flatMap((v, i) => (v == null ? [] : [{ i, v }]));
  if (!pts.length) return null;
  let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
  if (hi - lo < span) { const mid = (hi + lo) / 2; lo = mid - span / 2; hi = mid + span / 2; }
  const w = 390;
  const x = (i: number) => 4 + (i / Math.max(1, values.length - 1)) * (w - 16);
  const y = (v: number) => (hi === lo ? h / 2 : 14 + ((hi - v) / (hi - lo)) * (h - 28));
  const line = pts.map((p) => `${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <svg className="yo-chart yo-glow" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={colour} stopOpacity="0.5" /><stop offset="1" stopColor={colour} stopOpacity="0" /></linearGradient></defs>
      <polygon points={`${x(pts[0].i).toFixed(1)},${h} ${line} ${x(last.i).toFixed(1)},${h}`} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={colour} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 7px ${colour}aa)` }} />
      <path d={`M${x(last.i)} 4V${h}`} stroke="#fffdf2" strokeWidth="2" />
      <circle cx={x(last.i)} cy={y(last.v)} r="7" fill={colour} stroke="#0c151e" strokeWidth="2.5" />
    </svg>
  );
}

/** A drawn arrow, for steppers: never a text character. */
export const Arrow = ({ to }: { to: 'left' | 'right' }) => (
  <svg viewBox="0 0 13 20" width="13" height="20" aria-hidden="true"><path d={to === 'left' ? 'M11 2l-8 8 8 8' : 'M2 2l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** A roman numeral for an era, in Fraunces, lit in its colour. */
export const Roman = ({ children, colour = INK.era }: { children: string; colour?: string }) => <b className="yo-rom lit" style={tint(colour)}>{children}</b>;

/** A line through the days that have a value, with a dot on each reading when there are few. */
export function Line({ values, h = 110, colour, label, mark, dashed, span = 0 }: { values: (number | undefined | null)[]; h?: number; colour: string; label: string; mark?: number; dashed?: boolean; /** Smallest spread drawn, so a one-point wobble stays small. */ span?: number }) {
  const known = values.filter((v): v is number => v != null);
  let lo = Math.min(...known), hi = Math.max(...known);
  if (hi - lo < span) { const mid = (hi + lo) / 2; lo = mid - span / 2; hi = mid + span / 2; }
  const x = (i: number) => 8 + (i / Math.max(1, values.length - 1)) * (W - 16);
  const y = (v: number) => (hi === lo ? h / 2 : h - 10 - ((v - lo) / (hi - lo)) * (h - 20));
  const pts = values.flatMap((v, i) => (v == null ? [] : [{ i, v }]));
  return (
    <svg className="yo-chart" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={label}>
      <polyline points={pts.map((p) => `${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')} fill="none" stroke={colour} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? '9 7' : undefined} style={{ filter: `drop-shadow(0 0 6px ${colour}88)` }} />
      {pts.length <= 45 && pts.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r="3" fill="#fff" />)}
      {mark !== undefined && values[mark] != null && <circle cx={x(mark)} cy={y(values[mark]!)} r="7" fill="none" stroke="#fffdf2" strokeWidth="3" />}
    </svg>
  );
}

export const tint = (c: string) => ({ '--c': c } as CSSProperties);

/** Ink for each kind of number. Weight and waist are aqua, momentum blue: red reads as a downgrade. */
/** One colour per era, in order, wherever eras are drawn side by side. */
export const ERA_INKS = ['#8fe0dc', '#f6c891', '#cdc3ff', '#94cdff', '#a4f3cd', '#ffdc93'];

export const INK = { weight: '#7fe3f5', waist: '#7fe3f5', steps: '#a4f3cd', sleep: '#94cdff', protein: '#c0a5ff', kcal: '#ffb066', sets: '#82efc2', momentum: '#7fd8ff', gold: '#ffdc93', era: '#cdc3ff' } as const;
