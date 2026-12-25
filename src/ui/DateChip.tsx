import { useRef, type ReactNode } from 'react';
import { addDays, type DayKey } from '../domain/dates';
import { useToday } from '../db/hooks';
import { setParam, useRoute } from '../router';
import { dateChipLabel } from './dateLabel';
import { Icon } from './Icon';

/** The day a log sheet writes to: the ?d= param, or today. */
export function useLogDate(): [DayKey, (d: DayKey) => void] {
  const { params } = useRoute();
  const today = useToday();
  const date = params.get('d') ?? today;
  return [date, (d) => setParam('d', d === today ? undefined : d)];
}

/** Whether a picked or typed day may be used: a real value, inside min and max. */
export function dayAllowed(d: string, min: DayKey | undefined, max: DayKey): boolean {
  return !!d && d <= max && (min === undefined || d >= min);
}

/** A label that opens the phone's date picker: a see-through date input laid over whatever it wraps. */
export function DayPick({ value, onChange, min, max, className, label = 'Pick a day', children }: { value: DayKey; onChange: (d: DayKey) => void; min?: DayKey; max: DayKey; className?: string; label?: string; children: ReactNode }) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <label className={className}>
      {children}
      <input
        ref={picker}
        type="date"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        onChange={(e) => dayAllowed(e.target.value, min, max) && onChange(e.target.value)}
        onClick={() => picker.current?.showPicker?.()}
      />
    </label>
  );
}

/** Today · Yesterday · a picked day. Every log sheet carries one, so any day can be logged. */
export function DateChip({ value, onChange }: { value: DayKey; onChange: (d: DayKey) => void }) {
  const today = useToday();
  const yesterday = addDays(today, -1);
  const picked = value !== today && value !== yesterday;
  return (
    <div className="datechip" role="radiogroup" aria-label="Day">
      {[today, yesterday].map((d) => (
        <button key={d} type="button" role="radio" aria-checked={value === d} className={`chip sm${value === d ? ' on' : ''}`} onClick={() => onChange(d)}>
          {dateChipLabel(d, today)}
        </button>
      ))}
      <DayPick className={`chip sm datechip-pick${picked ? ' on' : ''}`} value={value} max={today} onChange={onChange}>
        <Icon name="calendar" size={15} stroke={1.8} />
        <span>{picked ? dateChipLabel(value, today) : 'Pick'}</span>
      </DayPick>
    </div>
  );
}
