import { daysBetween, type DayKey } from '../../domain/dates';
import type { FbPlayer } from '../players/types';

const YEARS_DAYS = 730;
const SESSION_MARK = 300;
const MATCH_MARK = 100;

type MarkReason = 'years' | 'sessions' | 'matches';

export function legendStart(p: FbPlayer, founded: DayKey): DayKey {
  return p.realId || p.signed >= founded ? p.signed : founded;
}

function tenureLabel(days: number): string {
  if (days >= YEARS_DAYS) return '2 of 2 years';
  const years = Math.floor(days / 365);
  const months = Math.floor((days % 365) * 12 / 365);
  const span = [
    years ? '1 year' : '',
    months ? `${months} ${months === 1 ? 'month' : 'months'}` : '',
  ].filter(Boolean).join(' ');
  return `${span || `${days} ${days === 1 ? 'day' : 'days'}`} of 2 years`;
}

export function legendMark(p: FbPlayer, o: { today: DayKey; founded: DayKey; sessions: number }): { progress: number; why?: MarkReason; label: string } {
  const days = Math.max(0, daysBetween(legendStart(p, o.founded), o.today));
  const count = Math.max(0, p.realId ? p.apps : o.sessions);
  const target = p.realId ? MATCH_MARK : SESSION_MARK;
  const rate = count / target;
  const tenure = days / YEARS_DAYS;
  const byCount = rate >= tenure && rate > 0;
  const progress = Math.min(1, Math.max(rate, tenure));
  const units = p.realId ? 'matches' : 'sessions';
  const label = byCount ? `${Math.min(count, target)} of ${target} ${units}` : tenureLabel(days);
  return progress === 1 ? { progress, why: byCount ? units : 'years', label } : { progress, label };
}

export function sessionsFor(dates: Set<DayKey>, from: DayKey, to: DayKey): number {
  let count = 0;
  for (const date of dates) if (date >= from && date <= to) count++;
  return count;
}
