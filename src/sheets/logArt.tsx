/* Small drawn parts the logging pages share (board 5, logs.js). */
import type { CSSProperties } from 'react';
import { MEAL_NAMES, MEALS, type Meal } from '../domain/types';

export const MEAL_COLOUR: Record<Meal, string> = { breakfast: '#ffe3b8', lunch: '#ffc178', snacks: '#f7dc7c', dinner: '#ff9f4d' };

/** A row of names, one chosen. */
export function Pick<T extends string>({ label, options, value, onChange, colour = '#ffd9ae', columns }: { label: string; options: { id: T; label: React.ReactNode }[]; value: T; onChange: (v: T) => void; colour?: string; columns?: number }) {
  return (
    <div className="tlg-pick" role="group" aria-label={label} style={{ '--c': colour, '--n': columns ?? options.length } as CSSProperties}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

export function PickMeal({ meal, onChange, label = 'Meal to log to' }: { meal: Meal; onChange: (m: Meal) => void; label?: string }) {
  return <Pick label={label} colour={MEAL_COLOUR[meal]} options={MEALS.map((m) => ({ id: m, label: MEAL_NAMES[m] }))} value={meal} onChange={onChange} />;
}

export const Chevron = () => (
  <svg viewBox="0 0 11 18" width="11" height="18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 2l7 7-7 7" /></svg>
);
export const Tick = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>
);
