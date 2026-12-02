import { yearOffered } from './yearPage';
import { checkInDue } from './checkinSchedule';
import { addDays, dayKey, daysBetween, type DayKey } from './dates';
import { fmtDayMonth } from './format';
import type { Day, Settings } from './types';
import { lastFullWeek } from './weekly';

export interface DueItem { id: 'year' | 'story' | 'checkin' | 'bridge' | 'backup' | 'checkup'; text: string; action: string; path: string }

const BACKUP_DAYS = 10;

/** The backup sentence, once ten days have gone by unsaved. */
export function backupLine(settings: Settings, today: DayKey, days: Day[]): string | undefined {
  if (!days.length) return undefined;
  const last = Math.max(settings.backup.lastQuick ?? 0, settings.backup.lastFull ?? 0);
  if (!last) return daysBetween(dayKey(new Date(settings.createdAt)), today) >= BACKUP_DAYS ? 'No backup yet' : undefined;
  const saved = dayKey(new Date(last));
  const gap = daysBetween(saved, today);
  return gap >= BACKUP_DAYS ? `Backup safe up to ${fmtDayMonth(saved)} · ${gap} days not saved` : undefined;
}

export function dueItems(i: { today: DayKey; settings: Settings; days: Day[]; lastCheckIn?: DayKey; storySeenWeek?: DayKey; checkupCount?: number; bridgeMeals?: number }): DueItem[] {
  const out: DueItem[] = [];
  if (yearOffered(i.settings, i.today)) out.push({ id: 'year', text: 'A year of this. Your year is ready', action: 'Open', path: '/year' });
  const week = lastFullWeek(i.today);
  const end = addDays(week, 6);
  if (i.storySeenWeek !== week && i.days.some((d) => d.date >= week && d.date <= end)) {
    out.push({ id: 'story', text: "Last week's story is ready", action: 'Open', path: '/reports/week' });
  }
  if (checkInDue(i.today, i.lastCheckIn, i.settings.createdAt)) out.push({ id: 'checkin', text: 'Your check-in is due', action: 'Open', path: '/checkin' });
  const bevel = i.bridgeMeals ?? 0;
  // Bevel meals that may repeat a Health entry wait for a yes or no. The line opens the review in the Health Bridge sheet.
  if (bevel > 0) out.push({ id: 'bridge', text: `${bevel} Bevel meal${bevel === 1 ? '' : 's'} to check`, action: 'Review', path: '/settings' });
  const backup = backupLine(i.settings, i.today, i.days);
  if (backup) out.push({ id: 'backup', text: backup, action: 'Save', path: '/settings' });
  const off = i.checkupCount ?? 0;
  if (off > 0) out.push({ id: 'checkup', text: off === 1 ? '1 thing in your data looks off' : `${off} things in your data look off`, action: 'Check', path: '/checkup' });
  return out;
}
