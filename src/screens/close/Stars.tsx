import { fmtDayMonth } from '../../domain/format';

/** How close the rings got, 0 to 1: a closed ring counts whole, an open one as far as it got. */
export function nearness(rings: { closed: boolean; progress: number }[]): number {
  return rings.length ? rings.reduce((n, r) => n + (r.closed ? 1 : Math.min(1, Math.max(0, r.progress))), 0) / rings.length : 0;
}

/** The last fortnight as stars (board 5 night): higher and brighter means closer. The last one is tonight's. A partial day has none. */
export function Stars({ near, from }: { near: (number | undefined)[]; from: string }) {
  const x = (k: number) => 16 + k * 23.6;
  const y = (q: number) => 250 - q * 180;
  const last = near.length - 1;
  return (
    <svg className="nt-stars" viewBox="0 0 354 300" role="img" aria-label={`How close you got to your rings on each of the last ${near.length} days, in percent: ${near.map((q) => (q === undefined ? 'partial day' : Math.round(q * 100))).join(', ')}`}>
      <defs>
        {(['#a4f3cd', '#94b8ff'] as const).map((c, i) => (
          <radialGradient key={c} id={`nt-${i}`}><stop offset=".1" stopColor={c} stopOpacity=".85" /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>
        ))}
      </defs>
      <polyline points={near.flatMap((q, k) => (q === undefined ? [] : `${x(k).toFixed(1)},${y(q)}`)).join(' ')} />
      {near.map((q, k) => q !== undefined && (
        <g key={k} className={k === last ? 'now' : undefined}>
          <circle cx={x(k)} cy={y(q)} r={k === last ? 14 + q * 24 : 7 + q * 16} fill={`url(#nt-${k === last ? 0 : 1})`} opacity={0.3 + q * 0.68} />
          <circle cx={x(k)} cy={y(q)} r={2.6 + q * 4.6} fill="#fff" opacity={0.5 + q * 0.5} />
        </g>
      ))}
      <text x="14" y="294">{fmtDayMonth(from)}</text>
      <text x="340" y="294" textAnchor="end" className="now">Today</text>
    </svg>
  );
}
