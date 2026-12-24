import type { CSSProperties, Dispatch, SetStateAction } from 'react';
import { DRINKS } from '../domain/foods';

/** Each drink's glass colour and bottle shape. */
const LOOK: Record<string, { c: string; shape: 'bottle' | 'can' | 'wine' | 'spirit' }> = {
  beer: { c: '#ffb347', shape: 'bottle' }, 'beer-pint': { c: '#ffd36b', shape: 'can' }, whisky: { c: '#e08a3c', shape: 'spirit' },
  vodka: { c: '#8fe6f2', shape: 'spirit' }, wine: { c: '#ff6fa8', shape: 'wine' }, mixer: { c: '#c99bff', shape: 'can' },
};
const PATH = {
  bottle: 'M17 4h10v14c6 5 7 10 7 16v34a4 4 0 01-4 4H14a4 4 0 01-4-4V34c0-6 1-11 7-16z',
  spirit: 'M17 6h10v12c9 3 12 8 12 15v35a4 4 0 01-4 4H9a4 4 0 01-4-4V33c0-7 3-12 12-15z',
  wine: 'M18 4h8v20c7 5 9 10 9 18v26a4 4 0 01-4 4H13a4 4 0 01-4-4V42c0-8 2-13 9-18z',
  can: 'M11 24h22l3 6v38l-3 4H11l-3-4V30z',
};

/** The bar: bottles on a shelf, tap one to pour a glass. The glasses on the counter are taken back with a tap. */
export function DrinkShelf({ counts, onChange }: { counts: Record<string, number>; onChange: Dispatch<SetStateAction<Record<string, number>>> }) {
  const set = (id: string, by: number) => onChange((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + by) }));
  const poured = DRINKS.filter((d) => counts[d.id]);
  return (
    <div className="lk-bar">
      <div className="lk-shelf">
        {DRINKS.map((d) => (
          <button key={d.id} type="button" style={{ '--c': LOOK[d.id].c } as CSSProperties} aria-label={`One more ${d.name}, ${d.measure}`} onClick={() => set(d.id, 1)}>
            <svg viewBox="0 0 44 76" width="44" height="76" aria-hidden="true"><path d={PATH[LOOK[d.id].shape]} fill="currentColor" fillOpacity=".85" /><path d="M14 44h16v14H14z" fill="#0c151e" fillOpacity=".55" /></svg>
            <b>{d.name}</b>
            <small>{d.measure}, about {d.kcal} kcal</small>
          </button>
        ))}
      </div>
      {poured.length > 0 && (
        <ul className="lk-counter" aria-label="Poured. Tap one to take it back">
          {poured.map((d) => (
            <li key={d.id}>
              <button type="button" className="lk-btn" style={{ '--c': LOOK[d.id].c } as CSSProperties} aria-label={`One less ${d.name}, ${counts[d.id]} poured`} onClick={() => set(d.id, -1)}>
                <span className="lk-glass" aria-hidden="true" />{counts[d.id]} × {d.name}, {d.measure} <span aria-hidden="true">−</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
