import { addDays, dayKey, weekStart } from '../domain/dates';
import { fmtDayMonth, fmtDayShort, fmtDuration, fmtTime } from '../domain/format';
import { useLiveQuery } from 'dexie-react-hooks';
import type { CSSProperties, ReactNode } from 'react';
import { db } from '../db/db';
import { checkInDueDate } from '../domain/checkinSchedule';
import { sleepMinutes } from '../domain/rings';
import { useAllDays, useEntries, useEntriesBetween, useMeasurements, useSettings, useToday } from '../db/hooks';
import { go, replaceSheet } from '../router';
import { Sheet } from '../ui/Sheet';
import { useLogDate } from '../ui/DateChip';
import { freeMealsThisWeek } from '../state/derived';
import { STATUSES } from '../ui/StatusRow';
import { endStatus, startStatus } from '../db/actions';
import { Chevron } from './logArt';
import './logs.css';

/** The lantern's shape says which is which, so colour never has to. */
const LANTERN: Record<string, ReactNode> = {
  '': <circle cx="28" cy="40" r="17" />,
  sick: <path d="M14 20h28v34Q28 66 14 54Z" />,
  injured: <path d="M21 22h14v11h11v14H35v11H21V47H10V33h11Z" />,
  travelling: <path d="M28 18L47 39 28 62 9 39Z" />,
  break: <ellipse cx="28" cy="40" rx="23" ry="17" />,
};

function Coin({ name, state, onClick, children }: { name: string; state: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="tlg-coin" onClick={onClick}>
      <svg viewBox="0 0 96 96" aria-hidden="true">{children}</svg>
      <b>{name}</b>
      <small>{state}</small>
    </button>
  );
}

function Row({ name, state, onClick, children }: { name: string; state: ReactNode; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="tlg-brow" onClick={onClick}>
      <svg viewBox="0 0 44 44" aria-hidden="true">{children}</svg>
      <span><b>{name}</b><small>{state}</small></span>
      <Chevron />
    </button>
  );
}

/**
 * + › More (board 5, "More logs"): three places that look different. The bar shelf for eating and drinking, the
 * measuring rule for your body, and a string of lanterns for how the day is, which relaxes targets while it lasts.
 */
export function MoreSheet() {
  const settings = useSettings();
  const today = useToday();
  const [date] = useLogDate();
  const entries = useEntries(date);
  const measurements = useMeasurements();
  const ws = weekStart(today);
  const weekEntries = useEntriesBetween(ws, addDays(ws, 6));
  const checkins = useLiveQuery(() => db.checkins.toArray(), []);
  const days = useAllDays();
  if (!settings || !entries || !measurements || !weekEntries || !checkins || !days) return <Sheet title="More logs">{null}</Sheet>;
  const d: Record<string, string> = date === today ? {} : { d: date };
  const day = days.find((x) => x.date === date);
  const drinks = entries.filter((e) => e.kind === 'drink').reduce((n, e) => n + (e.drink?.count ?? 1), 0);
  const freeUsed = freeMealsThisWeek(weekEntries, today);
  const lastWaist = [...measurements].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).reverse().find((m) => m.waistRelaxed !== undefined || m.waistStanding !== undefined);
  const due = checkInDueDate(checkins.map((c) => c.date).sort().pop(), settings.createdAt);
  const weighed = days.filter((x) => x.weightKg !== undefined && x.date <= date).sort((a, b) => a.date.localeCompare(b.date)).pop();
  const status = days.find((x) => x.date === today)?.status;
  const grey = '#56636e';
  const lanterns = [{ id: '', label: 'Ordinary' }, ...STATUSES];

  return (
    <Sheet title="More logs" sub={date === today ? `${fmtDayShort(dayKey())}, ${fmtTime(Date.now())}` : fmtDayShort(date)} page={{ c: '#ffc48a', d: '#7fe3f5', at: [0.4, 0.25] }} className="tlg">
      <section className="tlg-grp eat" aria-labelledby="tlg-g1">
        <h2 id="tlg-g1">Eating and drinking</h2>
        <div className="tlg-coins">
          <Coin name="Night out" state={day?.nightOut ? 'Saved tonight' : 'None today'} onClick={() => replaceSheet('nightout', d)}>
            <circle cx="48" cy="48" r="43" fill="#24102f" stroke="#ff6fde" strokeWidth="4" className="tlg-glow" style={{ '--c': '#ff4fd8' } as CSSProperties} />
            <path d="M28 28h34L45 48v18M34 68h22" fill="none" stroke="#8fe1ff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M68 40l3 7 7 1-5 5 2 7-7-4-7 4 2-7-5-5 7-1Z" fill="#ffc24a" />
          </Coin>
          <Coin name="Drinks" state={drinks ? `${drinks} today` : day?.noDrinks ? 'Nothing tonight' : 'None today'} onClick={() => replaceSheet('drink', d)}>
            <circle cx="48" cy="48" r="43" fill="#3a1b0c" stroke="#e7b45a" strokeWidth="4" />
            <path d="M24 30h34v42q0 6-6 6H30q-6 0-6-6Z" fill="#1b0e07" stroke="#fbeed6" strokeWidth="3" />
            <path d={`M27 ${drinks ? 44 : 66}h28v${drinks ? 28 : 6}q0 3-4 3H31q-4 0-4-3Z`} fill="#eea12d" />
            <path d="M58 40h8q8 0 8 9t-8 11h-8" fill="none" stroke="#fbeed6" strokeWidth="3" />
            {drinks > 0 && <path d="M24 44q4-9 11-5 5-8 12-2 9-4 11 7Z" fill="#fff6e2" />}
          </Coin>
          <Coin name="Free meal" state={freeUsed ? 'Used this week' : '1 left this week'} onClick={() => replaceSheet('free', d)}>
            <circle cx="48" cy="48" r="43" fill="#26333c" stroke="#e8f2f8" strokeWidth="4" />
            {[[34, 34, 10, '#ffc178'], [62, 32, 9, '#f7dc7c'], [68, 56, 10, '#ff9f4d']].map(([x, y, r, c]) => <circle key={x} cx={x} cy={y} r={r} fill={freeUsed ? grey : (c as string)} />)}
            <path d="M22 54q18-6 32 8q-16 16-32-8Z" fill={freeUsed ? grey : '#ffeed6'} />
          </Coin>
        </div>
      </section>

      <section className="tlg-grp body" aria-labelledby="tlg-g2">
        <h2 id="tlg-g2">Your body</h2>
        <Row name="Check-in" state={due <= today ? <><em className="tlg-due"><i aria-hidden="true" />Due</em>waist and photos</> : `Due ${fmtDayMonth(due)}`} onClick={() => go('/checkin')}>
          <rect x="4" y="12" width="36" height="26" rx="6" fill="none" stroke="#8fe6f2" strokeWidth="3" />
          <path d="M14 12l4-6h8l4 6" fill="none" stroke="#8fe6f2" strokeWidth="3" />
          <circle cx="22" cy="25" r="7" fill="#8fe6f2" />
        </Row>
        <Row name="Waist" state={lastWaist ? `${lastWaist.waistRelaxed ?? lastWaist.waistStanding} in ${lastWaist.waistRelaxed !== undefined ? 'relaxed' : 'tucked'}, ${fmtDayMonth(lastWaist.date)}` : 'Relaxed, tucked, slouched, shoulders'} onClick={() => replaceSheet('waist', d)}>
          <circle cx="22" cy="22" r="17" fill="none" stroke="#8fe6f2" strokeWidth="3" />
          <circle cx="22" cy="22" r="5" fill="#8fe6f2" />
          <path d="M22 39h20" stroke="#8fe6f2" strokeWidth="6" />
        </Row>
        <Row name="Weight" state={weighed ? `${weighed.weightKg!.toFixed(1)} kg ${weighed.date === today ? 'today' : `on ${fmtDayMonth(weighed.date)}`}` : 'Not logged'} onClick={() => replaceSheet('morning', d)}>
          <rect x="4" y="8" width="36" height="30" rx="9" fill="none" stroke="#8fe6f2" strokeWidth="3" />
          <path d="M12 20q10-9 20 0M22 22l5-7" fill="none" stroke="#8fe6f2" strokeWidth="3" strokeLinecap="round" />
        </Row>
        <Row name="Morning log" state={day?.sleep ? `Slept ${fmtDuration(sleepMinutes(day.sleep.asleep, day.sleep.woke))}` : 'Sleep, weight and yesterday’s steps'} onClick={() => replaceSheet('morning', d)}>
          <path d="M8 32a14 14 0 0 1 28 0" fill="none" stroke="#8fe6f2" strokeWidth="3" />
          <path d="M3 32h38M22 8v5M7 17l4 3M37 17l-4 3" stroke="#8fe6f2" strokeWidth="3" strokeLinecap="round" />
        </Row>
      </section>

      <section className="tlg-grp day" aria-labelledby="tlg-g3">
        <h2 id="tlg-g3">How the day is</h2>
        <div className="tlg-lanterns" role="group" aria-label="How the day is">
          {lanterns.map((s, i) => {
            const on = (status ?? '') === s.id;
            return (
              <button key={s.id} type="button" aria-pressed={on} onClick={() => void (s.id === '' || on ? endStatus(today) : startStatus(today, s.id as (typeof STATUSES)[number]['id']))}>
                <svg className="tlg-sway" style={{ '--d': `${i * -0.9}s` } as CSSProperties} viewBox="0 0 56 66" aria-hidden="true">
                  <path d="M28 0v18" stroke="#c9b48e" strokeWidth="2" />
                  <g fill={on ? '#ffd08a' : '#2a3440'} stroke="#ffe2b4" strokeWidth="2.5" strokeLinejoin="round" className={on ? 'tlg-glow' : undefined} style={{ '--c': '#ffb24a' } as CSSProperties}>{LANTERN[s.id]}</g>
                </svg>
                <span>{s.label}</span>
                {on && <small>Today</small>}
              </button>
            );
          })}
        </div>
        <small className="lk-gap">Sick, injured, travelling or on a break: targets relax to maintenance and the rotation squad plays until you switch it off.</small>
      </section>
    </Sheet>
  );
}
