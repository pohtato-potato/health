import { useState } from 'react';
import { addDays, daysBetween, type DayKey } from '../../domain/dates';
import { fmtDayMonth, fmtDuration, fmtInt } from '../../domain/format';
import { bodyChange, dailyChange, eras, ringsByDay, roman, seriesOf, sorted, type MeasureKey, type YouInput } from '../../domain/youStats';
import { go, setParam, useRoute } from '../../router';
import { INK, Pick, tint } from './kit';

type Hero = 'weight' | 'waist' | 'steps' | 'sleep';
const KINDS: [Hero, string][] = [['weight', 'Weight'], ['waist', 'Waist'], ['steps', 'Steps'], ['sleep', 'Sleep']];
const UNIT: Record<Hero, string> = { weight: 'kg', waist: 'in', steps: '', sleep: 'min' };
const one = (n: number) => n.toFixed(1);
export const valueWords = (k: MeasureKey, v: number) => (k === 'weight' ? `${one(v)} kg` : k === 'waist' ? `${one(v)} in` : k === 'sleep' ? `${fmtDuration(v)} asleep` : `${fmtInt(v)} steps`);

/** The one number at the top, and what it means in words. */
function headline(k: Hero, you: YouInput & { start: string }): { n?: string; words: string; line: string } {
  const all = seriesOf(k, you);
  if (k === 'weight' || k === 'waist') {
    const c = bodyChange(all);
    if (!c) return { words: all.size ? 'One reading so far' : `No ${k} reading yet`, line: 'Two readings show how far you have come.' };
    const n = Math.abs(c.delta).toFixed(1);
    const word = Number(n) === 0 ? 'level with day one' : k === 'weight' ? `${c.delta < 0 ? 'lighter' : 'heavier'} than day one` : `${c.delta < 0 ? 'smaller' : 'bigger'} than day one`;
    return { n, words: word, line: `${one(c.from)} ${UNIT[k]} on ${fmtDayMonth(c.fromDate!)}, ${one(c.to)} ${UNIT[k]} now` };
  }
  const c = dailyChange(all, you.start, you.today);
  if (!c) return { words: 'Still early', line: `Your first 30 days and your last 30 are compared after ${fmtDayMonth(addDays(you.start, 60))}.` };
  const n = fmtInt(Math.round(Math.abs(c.delta)));
  const words = k === 'steps' ? `${c.delta < 0 ? 'fewer' : 'more'} steps a day` : `${c.delta < 0 ? 'less' : 'more'} sleep a night`;
  const f = (v: number) => (k === 'steps' ? fmtInt(Math.round(v)) : fmtDuration(v));
  return { n, words: n === '0' ? 'level with your first 30 days' : words, line: `${f(c.from)} in your first 30 days, ${f(c.to)} in your last 30` };
}

const W = 390, H = 236;
// The sky behind: fixed places, so it is the same sky every time.
const CLOUDS = [[70, 74, 150, 78], [236, 150, 185, 90], [352, 66, 120, 70]] as const;
const DUST = Array.from({ length: 46 }, (_, i) => [(i * 137.5) % W, (i * 89.3 + 11) % (H - 26), 0.6 + (i % 3) * 0.35] as const);

/** Every day is a star: its height is that day's number, its size and brightness the rings closed. */
function Stars({ you, kind, at }: { you: YouInput & { start: string }; kind: Hero; at?: number }) {
  const all = seriesOf(kind, you);
  const n = daysBetween(you.start, you.today) + 1;
  const rings = ringsByDay(you);
  const list = sorted(all);
  const vals = list.map(([, v]) => v);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const x = (i: number) => ((i + 0.5) / n) * W;
  const y = (v: number) => (hi === lo ? (H - 40) / 2 : 22 + ((hi - v) / (hi - lo)) * (H - 62));
  // The trail is the seven-day run; the stars are the days themselves, scattered around it.
  const run = list.map(([d]) => {
    const near = list.filter(([e]) => e <= d && e > addDays(d, -7)).map(([, v]) => v);
    return [daysBetween(you.start, d), near.reduce((a, b) => a + b, 0) / near.length] as const;
  });
  const colour = INK[kind];
  const spans = eras(you.settings, you.start, you.today);
  return (
    <svg className="yo-sky" viewBox={`0 0 ${W} ${H + 6}`} role="img" aria-label={`All ${n} days as stars. Higher means a bigger number. Brighter means more rings closed.`}>
      <defs>
        <radialGradient id="yo-cloud">
          <stop offset="0" stopColor={colour} stopOpacity=".34" />
          <stop offset=".55" stopColor={colour} stopOpacity=".12" />
          <stop offset="1" stopColor={colour} stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="yo-clouds">
        {CLOUDS.map(([cx, cy, rx, ry]) => <ellipse key={cx} cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#yo-cloud)" />)}
      </g>
      {DUST.map(([cx, cy, r], i) => <circle key={i} className="yo-dust" style={{ animationDelay: `${-(i % 7) * 0.7}s` }} cx={cx} cy={cy} r={r} fill="#dff2ff" />)}
      <polyline className="yo-trail" points={run.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} fill="none" stroke={colour} strokeOpacity=".8" strokeWidth="2.2" strokeLinejoin="round" />
      {list.map(([d, v]) => {
        const i = daysBetween(you.start, d), q = rings.get(d) ?? 0, r = kind === 'waist' ? 4.6 : 0.9 + q * 0.62;
        const now = d === you.today;
        return (
          <g key={d} className="yo-star" style={{ animationDelay: `${Math.min(i, 120) * 24}ms` }}>
            <circle cx={x(i)} cy={y(v)} r={r * 3.4} fill={colour} opacity={0.05 + q * 0.05} />
            <circle cx={x(i)} cy={y(v)} r={now ? 5.5 : r} fill="#fff" opacity={now ? 1 : 0.42 + q * 0.145} />
          </g>
        );
      })}
      {list.length > 0 && (() => {
        // The newest star keeps a ring going out from it.
        const [d, v] = list[list.length - 1];
        return <circle className="yo-ping" cx={x(daysBetween(you.start, d))} cy={y(v)} r="8" fill="none" stroke={colour} strokeWidth="2.5" />;
      })()}
      {at !== undefined && <path d={`M${x(at)} 14V${H - 24}`} stroke="#fffdf2" strokeWidth="2.5" />}
      {spans.length > 1 && spans.map((e) => {
        const a = x(daysBetween(you.start, e.from)), b = x(daysBetween(you.start, e.to));
        return (
          <g key={e.n}>
            <path d={`M${a} ${H - 12}H${b}`} stroke="#cdc3ff" strokeWidth="3" strokeLinecap="round" />
            {b - a > 20 && <text x={(a + b) / 2} y={H + 5} textAnchor="middle" fill="#cdc3ff" fontSize="16" fontWeight="800">{roman(e.n)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** The top of You. Tap or drag along the stars to go back to any day. */
export function Hero({ you }: { you: YouInput & { start: string } }) {
  const { params } = useRoute();
  const picked = params.get('m') as Hero | null;
  const has = (k: Hero) => seriesOf(k, you).size > 0;
  const kind: Hero = KINDS.some(([k]) => k === picked) ? picked! : (KINDS.find(([k]) => has(k))?.[0] ?? 'weight');
  const [at, setAt] = useState<number>();
  const n = daysBetween(you.start, you.today) + 1;
  const day: DayKey | undefined = at === undefined ? undefined : addDays(you.start, at);
  const value = day ? seriesOf(kind, you).get(day) : undefined;
  const said = day ? `${fmtDayMonth(day)}, ${value === undefined ? 'not logged' : valueWords(kind, value)}` : 'Today';
  const h = headline(kind, you);
  const open = (i: number) => go('/day', { d: addDays(you.start, i) });
  return (
    <section style={tint(INK[kind])}>
      <div className="yo-hero">
        {h.n === undefined ? <b className="big words lit">{h.words}</b> : <><b className="big lit">{h.n}{UNIT[kind] && <em>{UNIT[kind]}</em>}</b><h2>{h.words}</h2></>}
        <small>{h.line}</small>
        {has(kind) && (
          <div className="yo-graph">
            <Stars you={you} kind={kind} at={at} />
            <input type="range" min={0} max={n - 1} value={at ?? n - 1} aria-label="Go back to a day. Enter opens it." aria-valuetext={said}
              onChange={(e) => setAt(Number(e.target.value))}
              onPointerUp={(e) => open(Number(e.currentTarget.value))}
              onKeyDown={(e) => { if (e.key === 'Enter') open(Number(e.currentTarget.value)); }} />
            {at !== undefined && <span className="yo-marklab" style={{ left: `${((at + 0.5) / n) * 100}%`, transform: `translateX(-${((at + 0.5) / n) * 100}%)` }}>{said}</span>}
          </div>
        )}
        {has(kind) && <small>Each star is a day. Brighter means more rings closed. Tap or drag to go back to any of them.</small>}
      </div>
      <div className="lk-pad"><Pick label="Measure" items={KINDS} value={kind} onPick={(k) => { setAt(undefined); setParam('m', k); }} /></div>
    </section>
  );
}
