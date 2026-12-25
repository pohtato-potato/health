import { useEffect, useMemo } from 'react';
import { useAllDays, useSettings, useToday } from '../../../db/hooks';
import { fmtDayMonth, fmtInt } from '../../../domain/format';
import { ALL_STATES, POSTCARDS } from '../../../domain/walk';
import { go, useRoute } from '../../../router';
import { arrivalFor, passportPages } from '../../../walk/arrivals';
import { cardFor } from '../../../walk/cards';
import { stepsByDay } from '../../../walk/runs';
import { kmAhead, passedOn, placeById, walkDays, CITY_LIST } from '../../../walk/map/model';
import { journeyStart } from '../../../domain/journeyClock';
import { Head } from './Bits';
import './walk-map.css';

interface Reached {
  name: string;
  line: string;
  facts: string[];
  chapterDone?: number;
}

/**
 * Reaching a place, at #/arrive: a small place (?p=), a city (?c=&ch=) or a new state (?s=), lit by your lantern.
 * Only what you've really walked to shows here; anything else says how far it still is.
 */
export function ReachingPage() {
  const params = useRoute().params;
  const today = useToday();
  const days = useAllDays();
  const settings = useSettings();
  const walk = useMemo(() => (days && settings ? walkDays(days, journeyStart(settings, days), today) : undefined), [days, settings, today]);
  const bare = !params.get('p') && !params.get('s') && !params.get('c');
  useEffect(() => {
    if (bare) go('/walk', undefined, { replace: true });
  }, [bare]);
  if (bare || !walk || !days || !settings) return <div className="page" />;
  const steps = stepsByDay(days);
  const found = find();

  function find(): Reached | { name?: string; ahead?: number } {
    const p = placeById(params.get('p'));
    if (p) {
      const date = passedOn(walk!, p.km);
      return date ? { name: p.name, line: `${fmtInt(p.km)} km from Delhi, on ${fmtDayMonth(date)}.`, facts: p.facts.slice(0, 3) } : { name: p.name, ahead: kmAhead(walk!.km, p.km) };
    }
    const state = params.get('s');
    if (state) {
      const i = passportPages(steps).findIndex((x) => x.state === state);
      if (i < 0) return ALL_STATES.some((x) => x.name === state) ? { name: state } : {};
      const page = passportPages(steps)[i];
      const km = ALL_STATES.find((s) => s.name === state)!.km;
      return { name: state, line: `${fmtInt(km)} km from Delhi, on ${fmtDayMonth(page.date)}.`, facts: [`That makes ${i + 1} of the states and territories walked into.`] };
    }
    const name = params.get('c') ?? '';
    const ch = params.get('ch');
    const a = arrivalFor(name, steps, journeyStart(settings!, days!), ch ? Number(ch) : undefined);
    if (a) {
      const card = cardFor(a.name);
      return {
        name: a.name,
        line: `${fmtInt(a.km)} km from Delhi, on ${fmtDayMonth(a.date)}, day ${fmtInt(a.dayN)} of the walk.`,
        facts: [POSTCARDS[a.name], card?.eat && `To eat: ${card.eat}`, card?.hear && `To hear: ${card.hear}`, card?.land, `${fmtInt(a.heightM)} m above the sea.`].filter((f): f is string => !!f),
        chapterDone: params.get('end') === '1' ? a.chapter : undefined,
      };
    }
    const city = CITY_LIST.find((c) => c.name === name && c.km > walk!.km);
    return city ? { name, ahead: kmAhead(walk!.km, city.km) } : {};
  }

  if (!('facts' in found))
    return (
      <div className="page wkp">
        <Head title={found.name ?? 'Not on the road'} sub={found.ahead ? `${fmtInt(found.ahead)} km ahead` : 'You haven’t reached it yet.'} />
        <div className="wk-pad">
          <button type="button" className="wk-btn wide" onClick={() => go('/walk', undefined, { replace: true })}>
            Back to the walk
          </button>
        </div>
      </div>
    );

  return (
    <div className="page wkp">
      <div className="wk-arrive">
        <Night name={found.name} />
        <div className="title">
          <span>You’ve reached</span>
          <h1>{found.name}</h1>
          <p>{found.line}</p>
        </div>
      </div>
      <div className="wk-text">
        {found.facts.map((f) => (
          <p key={f}>{f}</p>
        ))}
        {found.chapterDone && (
          <button type="button" className="wk-btn main wide" onClick={() => go('/chapter', { n: String(found.chapterDone) }, { replace: true })}>
            Play the chapter film
          </button>
        )}
        <button type="button" className={`wk-btn wide${found.chapterDone ? '' : ' main'}`} onClick={() => go('/walk', undefined, { replace: true })}>
          Back to the walk
        </button>
      </div>
    </div>
  );
}

const hill = (y: number, a: number, seed: number) => {
  let d = `M-20 440V${y}`;
  for (let x = -20; x <= 420; x += 20) d += `L${x} ${(y - a * Math.max(0, Math.sin(x / 47 + seed) + 0.55 * Math.sin(x / 19 + seed * 2)) ** 0.35).toFixed(1)}`;
  return `${d}V440Z`;
};

/** A night by water, and you with your lantern. */
function Night({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 390 470" role="img" aria-label={`You at night at ${name}, your lantern lit.`}>
      <defs>
        <radialGradient id="wk-lp">
          <stop offset="0" stopColor="#ffe0a6" stopOpacity=".95" />
          <stop offset=".25" stopColor="#ffb14f" stopOpacity=".42" />
          <stop offset="1" stopColor="#ff9a3d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="wk-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fc8ff" />
          <stop offset="1" stopColor="#0f2f7a" />
        </linearGradient>
      </defs>
      {Array.from({ length: 40 }, (_, i) => (
        <circle key={i} className="tw" style={{ '--d': `${(i % 7) * 0.6}s` } as React.CSSProperties} cx={(i * 137.5) % 390} cy={Math.round((i * 61.8) % 170)} r={i % 5 ? 1.2 : 2.1} />
      ))}
      <path d={hill(226, 30, 2)} fill="#1b2c6b" />
      <path d="M0 226H390V400Q200 372 0 404Z" fill="url(#wk-water)" />
      {Array.from({ length: 22 }, (_, i) => (
        <path key={i} className="shim" style={{ '--d': `${(i % 6) * 0.4}s` } as React.CSSProperties} d={`M${(i * 83) % 360} ${238 + i * 7}h${22 + i * 2.2}`} stroke="#eaf8ff" strokeWidth={1.5 + i * 0.09} strokeLinecap="round" />
      ))}
      <path d="M0 404Q200 372 390 400V470H0Z" fill="#081026" />
      <g transform="translate(120 412) scale(1.4)" className="man">
        <path d="M0 -27L-1 -13L-2 0h7M0 -27L1 -13L0 0h7" />
        <path className="coat" d="M-5 -50q5 -5 10 0l2 23h-13z" />
        <path className="pack" d="M-13 -50h8v20h-8q-3 -10 0 -20z" />
        <circle className="head" cx="1" cy="-59" r="6.5" />
        <path d="M2 -47L13 -36L17 -34" />
        <g className="lamp">
          <circle r="58" cx="18" cy="-24" fill="url(#wk-lp)" />
          <path className="handle" d="M17 -34v4" />
          <rect className="flame" x="13" y="-30" width="9" height="12" rx="2.5" />
        </g>
      </g>
    </svg>
  );
}
