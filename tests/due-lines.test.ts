import { describe, expect, it } from 'vitest';
import { dueItems, backupLine } from '../src/domain/dueLines';
import { addDays } from '../src/domain/dates';
import { defaultSettings } from '../src/db/actions';
import type { Day, Settings } from '../src/domain/types';

const TODAY = '2026-11-05'; // A Thursday. The last full week began on Monday 26 October.
const at = (date: string) => new Date(`${date}T12:00:00`).getTime();
const settings = (over: Partial<Settings['backup']> = {}, created = '2026-01-01'): Settings => ({
  ...defaultSettings(),
  createdAt: at(created),
  backup: { nudgeDays: 7, ...over },
});
const lastWeek: Day[] = [{ date: '2026-10-28', steps: 5000 } as Day];
const base = { today: TODAY, lastCheckIn: TODAY };

describe('dueItems', () => {
  it('fixed order: story, then check-in, then backup', () => {
    const items = dueItems({ today: TODAY, settings: settings(), days: lastWeek, lastCheckIn: '2026-09-01' });
    expect(items.map((x) => x.id)).toEqual(['story', 'checkin', 'backup']);
  });

  it('check-in is due 28 days after the last one, and listed until it is done', () => {
    const ids = (last: string) => dueItems({ today: TODAY, settings: settings({ lastQuick: at(TODAY) }), days: [], lastCheckIn: last }).map((x) => x.id);
    expect(ids(addDays(TODAY, -27))).not.toContain('checkin');
    expect(ids(addDays(TODAY, -28))).toContain('checkin');
    expect(ids(addDays(TODAY, -60))).toContain('checkin');
    const item = dueItems({ today: TODAY, settings: settings({ lastQuick: at(TODAY) }), days: [], lastCheckIn: addDays(TODAY, -28) }).find((x) => x.id === 'checkin')!;
    expect(item).toMatchObject({ text: 'Your check-in is due', path: '/checkin' });
  });

  it('with no check-in yet, it is due 3 days after the app was started', () => {
    const ids = (created: string) => dueItems({ today: TODAY, settings: settings({ lastQuick: at(TODAY) }, created), days: [] }).map((x) => x.id);
    expect(ids(addDays(TODAY, -2))).not.toContain('checkin');
    expect(ids(addDays(TODAY, -3))).toContain('checkin');
  });

  it('Bevel meals to check get a line, singular and plural, between the check-in and the backup', () => {
    const items = (n: number) => dueItems({ today: TODAY, settings: settings(), days: lastWeek, storySeenWeek: '2026-10-26', lastCheckIn: '2026-09-01', bridgeMeals: n });
    expect(items(0).map((x) => x.id)).toEqual(['checkin', 'backup']);
    expect(items(1).find((x) => x.id === 'bridge')?.text).toBe('1 Bevel meal to check');
    expect(items(10).find((x) => x.id === 'bridge')?.text).toBe('10 Bevel meals to check');
    expect(items(10).map((x) => x.id)).toEqual(['checkin', 'bridge', 'backup']);
  });

  it('story goes once that week has been opened', () => {
    const items = dueItems({ ...base, settings: settings({ lastQuick: at(TODAY) }), days: lastWeek, storySeenWeek: '2026-10-26' });
    expect(items.map((x) => x.id)).not.toContain('story');
  });

  it('story goes with no data that week', () => {
    const items = dueItems({ ...base, settings: settings({ lastQuick: at(TODAY) }), days: [{ date: '2026-10-01', steps: 1 } as Day] });
    expect(items.map((x) => x.id)).not.toContain('story');
  });

  it('nothing due gives an empty list', () => {
    expect(dueItems({ ...base, settings: settings({ lastQuick: at(TODAY) }), days: [] })).toEqual([]);
  });
});

describe('backupLine', () => {
  const days = lastWeek;
  it('is silent at 9 days and due at 10', () => {
    expect(backupLine(settings({ lastQuick: at(addDays(TODAY, -9)) }), TODAY, days)).toBeUndefined();
    expect(backupLine(settings({ lastQuick: at('2026-10-26') }), TODAY, days)).toBe('Backup safe up to 26 Oct · 10 days not saved');
  });

  it('no backup ever: silent for 9 days of use, "No backup yet" at 10', () => {
    expect(backupLine(settings({}, addDays(TODAY, -9)), TODAY, days)).toBeUndefined();
    expect(backupLine(settings({}, addDays(TODAY, -10)), TODAY, days)).toBe('No backup yet');
  });

  it('no data means nothing to back up', () => {
    expect(backupLine(settings({}, addDays(TODAY, -30)), TODAY, [])).toBeUndefined();
  });

  it('a full backup counts too, and the later one wins', () => {
    const line = backupLine(settings({ lastQuick: at('2026-10-01'), lastFull: at(addDays(TODAY, -2)) }), TODAY, days);
    expect(line).toBeUndefined();
  });
});
