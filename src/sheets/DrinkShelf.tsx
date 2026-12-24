import { useId, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react';
import { DRINKS } from '../domain/foods';
import './logs.css';

type Glass = 'peg' | 'high' | 'wine' | 'mug' | 'pils' | 'tall';
type Bottle = 'whisky' | 'vodka' | 'wine' | 'beer' | 'can' | 'mixer';
/** Each drink's colour, bottle, glass and the short name on the shelf. */
const LOOK: Record<string, { c: string; bottle: Bottle; glass: Glass; name: string }> = {
  whisky: { c: '#e8901f', bottle: 'whisky', glass: 'peg', name: 'Whisky or rum' },
  vodka: { c: '#bfeadf', bottle: 'vodka', glass: 'high', name: 'Gin or vodka' },
  wine: { c: '#8e1f45', bottle: 'wine', glass: 'wine', name: 'Wine' },
  beer: { c: '#f0aa24', bottle: 'beer', glass: 'mug', name: 'Beer bottle' },
  'beer-pint': { c: '#f4c040', bottle: 'can', glass: 'pils', name: 'Beer can' },
  mixer: { c: '#6b2412', bottle: 'mixer', glass: 'tall', name: 'Cola mixer' },
};
const SHELVES = [['whisky', 'vodka', 'wine'], ['beer', 'beer-pint', 'mixer']];

/** [outline, where the liquid starts, where the neck's cap sits] */
const BOTTLES: Record<Bottle, [string, number, number]> = {
  whisky: ['M23 8h14v20l12 11q5 4 5 12v69q0 8-8 8H14q-8 0-8-8V51q0-8 5-12l12-11Z', 52, 8],
  vodka: ['M24 6h12v24q10 4 10 14v80q0 4-4 4H18q-4 0-4-4V44q0-10 10-14Z', 46, 6],
  wine: ['M25 6h10v36c0 10 13 14 13 28v54q0 4-4 4H16q-4 0-4-4V70c0-14 13-18 13-28Z', 62, 6],
  beer: ['M24 6h12v30c0 10 12 16 12 30v58q0 4-4 4H16q-4 0-4-4V66c0-14 12-20 12-30Z', 56, 6],
  can: ['M13 50q17-8 34 0v74q-17 8-34 0Z', 52, 50],
  mixer: ['M25 50h10v10c0 8 9 10 9 20s-3 10-3 16 4 10 4 18q0 8-6 14H21q-6-6-6-14c0-8 4-12 4-18s-3-6-3-16 9-12 9-20Z', 70, 50],
};
const GLASSES: Record<Glass, [string, number]> = {
  peg: ['M9 30h34l-4 44H13Z', 50], high: ['M13 16h26l-3 58H16Z', 32], wine: ['M12 14h28q5 28-12 32v24h10v4H14v-4h10V46Q7 42 12 14Z', 28],
  mug: ['M8 18h28v56H8Z', 28], pils: ['M12 14h28l-7 60H19Z', 28], tall: ['M14 20h24l-2 54H16Z', 32],
};

function BottleArt({ id }: { id: string }) {
  const clip = useId();
  const { c, bottle } = LOOK[id];
  const [path, level, cap] = BOTTLES[bottle];
  const can = bottle === 'can';
  return (
    <svg className="tlg-bot" viewBox="0 0 60 132" aria-hidden="true">
      <defs><clipPath id={clip}><path d={path} /></clipPath></defs>
      <path d={path} fill={can ? '#c9922b' : '#241610'} />
      <g clipPath={`url(#${clip})`}>
        {!can && <path d={`M0 ${level}q15-4 30 0t30 0V132H0Z`} fill={c} />}
        <rect x="0" y={can ? 74 : 86} width="60" height="26" fill="#f3e3c2" />
        <path d={`M0 ${can ? 79 : 91}h60M0 ${can ? 95 : 107}h60`} stroke="#7a3b17" strokeWidth="1.5" />
        <circle cx="30" cy={can ? 87 : 99} r="5" fill={c} />
        <path className="tlg-glint" d="M17 30V124" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      </g>
      <path d={path} fill="none" stroke="#f8e0b0" strokeWidth="1.8" strokeLinejoin="round" />
      {can
        ? <ellipse cx="30" cy="50" rx="17" ry="4" fill="#e8e2d4" />
        : <rect x={bottle === 'mixer' ? 24 : 22} y={cap - 5} width={bottle === 'mixer' ? 12 : 16} height="8" rx="2" fill={bottle === 'mixer' ? '#d8402a' : '#d8a84a'} />}
    </svg>
  );
}

function GlassArt({ id, pour }: { id: string; pour: boolean }) {
  const clip = useId();
  const { c, glass } = LOOK[id];
  const [path, top] = GLASSES[glass];
  const ice = glass === 'peg' || glass === 'high';
  const foam = glass === 'mug' || glass === 'pils';
  return (
    <svg className="tlg-gl" viewBox="0 0 52 78" aria-hidden="true">
      <defs><clipPath id={clip}><path d={path} /></clipPath></defs>
      <path d={path} fill="#1b0f09" fillOpacity=".8" />
      <g clipPath={`url(#${clip})`}>
        <g className={pour ? 'tlg-fill' : undefined}>
          <rect x="0" y={top} width="52" height="60" fill={c} />
          {ice && (
            <g className={pour ? 'tlg-ice' : undefined}>
              <rect x="15" y={top - 2} width="12" height="12" rx="2" fill="#fff" opacity=".5" transform={`rotate(-14 21 ${top + 4})`} />
              <rect x="26" y={top + 4} width="11" height="11" rx="2" fill="#fff" opacity=".4" transform={`rotate(16 31 ${top + 9})`} />
            </g>
          )}
        </g>
      </g>
      <path d={path} fill="none" stroke="#fbeed6" strokeWidth="2" strokeLinejoin="round" />
      {foam && (
        <g className={pour ? 'tlg-foam' : undefined} fill="#fff6e2">
          {(glass === 'mug' ? [[13, 26], [21, 23], [30, 26]] : [[18, 25], [26, 22], [34, 25]]).map(([x, y]) => <circle key={x} cx={x} cy={y} r="7" />)}
        </g>
      )}
      {glass === 'mug' && <path d="M36 30h6q8 0 8 12t-8 14h-6" fill="none" stroke="#fbeed6" strokeWidth="3" />}
      {glass === 'high' && <circle cx="39" cy="17" r="8" fill="#c8ee6a" stroke="#f4ffd2" strokeWidth="2" />}
      {glass === 'tall' && <path d="M30 40L40 4" stroke="#ff8a70" strokeWidth="3" strokeLinecap="round" />}
      <path d="M17 36l2 28" stroke="#fff" strokeOpacity=".55" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** The bar: two lit shelves of bottles, tap one to pour. The glasses on the counter are taken back with a tap. */
export function DrinkShelf({ counts, onChange }: { counts: Record<string, number>; onChange: Dispatch<SetStateAction<Record<string, number>>> }) {
  // The last drink poured, so only its bottle tips and only its new glass fills.
  const [pour, setPour] = useState<{ id: string; n: number } | null>(null);
  const [n, setN] = useState(0);
  const set = (id: string, by: number) => {
    setPour(by > 0 ? { id, n: n + 1 } : null);
    setN(n + 1);
    onChange((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + by) }));
  };
  const byId = new Map(DRINKS.map((d) => [d.id, d]));
  const poured = DRINKS.filter((d) => counts[d.id]);
  return (
    <div className="tlg-bar">
      <div className="tlg-shelves">
        {SHELVES.map((row, r) => (
          <div key={r} className="tlg-plank">
            {row.map((id, i) => {
              const d = byId.get(id)!;
              const tip = pour?.id === id;
              return (
                <button key={id} type="button" aria-label={`One more ${d.name}, ${d.measure}${counts[id] ? `, ${counts[id]} on the bar` : ''}`} onClick={() => set(id, 1)}>
                  <span key={tip ? pour.n : 'idle'} className={`tlg-bw ${tip ? 'tlg-tip' : 'tlg-idle'}`} style={{ '--d': `${(r * 3 + i) * -0.8}s` } as CSSProperties}><BottleArt id={id} /></span>
                  <b>{LOOK[id].name}</b>
                  <small>{d.measure}</small>
                  <small>{d.kcal} kcal</small>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="tlg-counter" role="group" aria-label="Poured. Tap a glass to take it back">
        {!poured.length && <p>The bar is clear. Tap a bottle to pour.</p>}
        {poured.flatMap((d) => Array.from({ length: counts[d.id] }, (_, i) => {
          const fresh = pour?.id === d.id && i === counts[d.id] - 1;
          return (
            <button key={`${d.id}-${i}${fresh ? `-${pour.n}` : ''}`} type="button" aria-label={`One less ${d.name}, ${counts[d.id]} poured`} onClick={() => set(d.id, -1)}>
              {fresh && <span className="tlg-pourer" aria-hidden="true"><BottleArt id={d.id} /><i style={{ background: LOOK[d.id].c }} /></span>}
              <GlassArt id={d.id} pour={fresh} />
            </button>
          );
        }))}
      </div>
      {poured.length > 0 && <p className="tlg-hint">{poured.map((d) => `${counts[d.id]} × ${LOOK[d.id].name}`).join(', ')}. Tap a glass to take it back.</p>}
    </div>
  );
}
