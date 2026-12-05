import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { defaultSettings } from '../../src/db/actions';
import type { Day } from '../../src/domain/types';
import { dayScore, goodWeek, strongDay } from '../../src/football/habitDay';
import type { Health } from '../../src/football/store/gather';
import { allAxes } from '../../src/football/types';

const date = '2026-11-07';
const day = (date: string, score: number): Day => ({
  date, seal: { at: 0, values: allAxes(score), flags: {} },
});
const health = (...days: Day[]): Health => ({
  settings: defaultSettings(),
  days: new Map(days.map((d) => [d.date, d])),
  sessions: [], kcal: new Map(), measures: [], sets: [], meals: new Map(), walks: [], routes: [],
});

describe('habit days', () => {
  it('a die of 5 is a strong day, a die of 4 or a missing day is not', () => {
    expect(strongDay(health(day(date, 14)), date)).toBe(true);
    expect(strongDay(health(day(date, 10)), date)).toBe(false);
    expect(strongDay(health(), date)).toBe(false);
    expect(dayScore(health(), date)).toBeUndefined();
  });

  it('averages unflagged axes and skips a flagged axis in a weekly count', () => {
    const days = Array.from({ length: 5 }, (_, i) => day(addDays(date, -i), 10));
    days[0].seal!.values.Rest = 1;
    days[0].seal!.flags.Rest = 'not-logged';
    const h = health(...days);
    expect(dayScore(h, date)).toBe(10);
    expect(goodWeek(h, date)).toBe(true);
    expect(goodWeek(h, date, 'Pace')).toBe(true);
    expect(goodWeek(h, date, 'Rest')).toBe(false);
  });

  it('a good week needs five of the seven days ending today at die 4', () => {
    const days = [0, 1, 2, 3, 6].map((i) => day(addDays(date, -i), 10));
    expect(goodWeek(health(...days), date)).toBe(true);
    expect(goodWeek(health(...days.slice(0, 4), day(addDays(date, -7), 14)), date)).toBe(false);
  });
});
