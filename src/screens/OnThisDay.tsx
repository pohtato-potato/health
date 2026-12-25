import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { achievementById } from '../domain/achievements';
import { parseDay, dayKey, type DayKey } from '../domain/dates';
import { festivalOn } from '../domain/festivals';
import { fmt1, fmtDayShort, fmtInt } from '../domain/format';
import { findSession } from '../domain/plan';
import { weightTrend } from '../domain/streaks';
import { arrivals, kmFromSteps } from '../domain/walk';
import { stateAt } from '../domain/regions';
import { bump } from '../db/actions';
import { db } from '../db/db';
import { useAllDays, useAllEntries, useSessions, useSettings, useToday } from '../db/hooks';
import { dayRings } from '../state/derived';
import { Field, HUE } from '../look/Page';

/** The same date a year, six months, three months or a month back: the oldest one with something in it. */
export function memoryDates(today: DayKey): { date: DayKey; label: string }[] {
  const back = (months: number) => {
    const d = parseDay(today);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() - months);
    // Skip dates that don't exist, like 31 June.
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    if (day > last) return undefined;
    d.setDate(day);
    return dayKey(d);
  };
  return [
    { m: 12, label: 'A year ago today' },
    { m: 6, label: 'Six months ago today' },
    { m: 3, label: 'Three months ago today' },
    { m: 1, label: 'A month ago today' },
  ].flatMap((x) => {
    const date = back(x.m);
    return date ? [{ date, label: x.label }] : [];
  });
}

const HIDDEN_KEY = 'health.onthisday.hidden';
function readHidden(): string | null {
  try {
    return localStorage.getItem(HIDDEN_KEY);
  } catch {
    return null;
  }
}

export function OnThisDayCard() {
  const settings = useSettings();
  const today = useToday();
  const days = useAllDays();
  const entries = useAllEntries();
  const sessions = useSessions();
  const wins = useLiveQuery(() => db.wins.toArray(), []);
  const unlocks = useLiveQuery(() => db.achievements.toArray(), []);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(() => readHidden() === today);
  if (!settings || !days || !entries || !sessions || !wins || !unlocks) return null;

  const has = (d: DayKey) => days.some((x) => x.date === d && (x.steps !== undefined || x.morning)) || entries.some((e) => e.date === d);
  const pick = memoryDates(today).find((m) => has(m.date));
  if (!pick || hidden) return null;
  const d = pick.date;
  const day = days.find((x) => x.date === d);
  const es = entries.filter((e) => e.date === d);
  const { rings } = dayRings(settings, d, day, es);
  const trend = weightTrend(days.filter((x) => x.weightKg !== undefined).map((x) => ({ date: x.date, kg: x.weightKg! })));
  const then = [...trend].reverse().find((t) => t.date <= d)?.trend;
  const now = trend[trend.length - 1]?.trend;
  const session = sessions.find((s) => s.status === 'done' && s.date === d);
  const steps = new Map(days.filter((x) => x.steps !== undefined).map((x) => [x.date, x.steps!]));
  const city = arrivals(steps).find((a) => a.date === d && a.km > 0)?.name;
  const kmThen = kmFromSteps(days.filter((x) => x.date <= d).reduce((n, x) => n + (x.steps ?? 0), 0));
  const lines = [
    rings.perfect && 'a perfect day',
    session && `${(settings.plan && findSession(settings.plan, session.session)?.name) ?? `Session ${session.session}`}`,
    city && `you walked into ${city}`,
    festivalOn(d)?.day === d && festivalOn(d)!.name,
    day?.nightOut && 'a night out',
  ].filter(Boolean) as string[];
  const place = stateAt(kmThen);
  const dayWins = wins.filter((w) => w.date === d);
  const dayAch = unlocks.filter((u) => u.date === d && !u.quiet).map((u) => achievementById(u.id)?.name).filter(Boolean) as string[];

  const extras = [
    ...dayWins.map((w) => `Win: ${w.text}`),
    ...(dayAch.length ? [`Unlocked: ${dayAch.join(', ')}.`] : []),
    ...(es.length ? [`Ate: ${[...new Set(es.filter((e) => e.kind === 'food').map((e) => e.name))].slice(0, 5).join(', ') || 'quick adds'}.`] : []),
  ];
  return (
    <MemoryCard
      when={`${pick.label.replace(/ today$/, '')}, ${fmtDayShort(d)}`}
      figure={day?.steps !== undefined ? fmtInt(day.steps) : undefined}
      line={day?.steps !== undefined ? `steps${place ? ` in ${place}` : ''}${lines.length ? `, and ${lines.join(', ')}` : ''}.` : lines.length ? `${lines.join(', ')}.` : 'A quiet day, logged all the same.'}
      then={then === undefined ? undefined : fmt1(then)}
      now={now === undefined ? undefined : fmt1(now)}
      extras={extras}
      open={open}
      onHide={() => {
        setHidden(true);
        try {
          localStorage.setItem(HIDDEN_KEY, today);
        } catch {
          /* storage can be unavailable; it stays hidden until reload */
        }
      }}
      onToggle={() => {
        if (!open) void bump('onthisday', { day: today });
        setOpen(!open);
      }}
    />
  );
}

/**
 * On this day (design board 5), on Today on a memory date only: that day's steps in light, where you were, and your
 * weight then and now. Remember more opens the wins, unlocks and food, and the way to put it away.
 */
export function MemoryCard({ when, figure, line, then, now, extras, open, onToggle, onHide }: { when: string; /** That day's steps. */ figure?: string; line: string; /** Trend weight that day and now. */ then?: string; now?: string; extras: string[]; open: boolean; onToggle: () => void; onHide: () => void }) {
  return (
    <Field name="On this day" hue={HUE.day} className="lk-otd">
      <small>{when}</small>
      {figure && <b className="big">{figure}</b>}
      <p>{line}</p>
      {then && now && <p>{then} kg then, <b style={{ color: 'var(--weight)' }}>{now} kg</b> now</p>}
      {open && extras.map((x) => <p key={x}>{x}</p>)}
      <div className="lk-acts">
        {extras.length > 0 && <button type="button" className="lk-btn" aria-expanded={open} onClick={onToggle}>{open ? 'Less' : 'Remember more'}</button>}
        {(open || !extras.length) && <button type="button" className="lk-btn" onClick={onHide}>Put it away</button>}
      </div>
    </Field>
  );
}
