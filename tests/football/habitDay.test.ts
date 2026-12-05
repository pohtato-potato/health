import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { defaultSettings } from '../../src/db/actions';
import type { Day } from '../../src/domain/types';
import { goodWeek, strongDay } from '../../src/football/habitDay';
import type { FbSave } from '../../src/football/store/tables';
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

const save = {} as FbSave;
describe('habit days, on the shared 2a scale', () => {
  it('a die of 5 is a strong day, a die of 4 or a missing day is not', () => {
    expect(strongDay(save, health(day(date, 14)), date)).toBe(true);
    expect(strongDay(save, health(day(date, 10)), date)).toBe(false);
    expect(strongDay(save, health(), date)).toBe(false);
  });

  it('a unit flagged as not logged does not count toward its good week', () => {
    const days = Array.from({ length: 5 }, (_, i) => day(addDays(date, -i), 10));
    days[0].seal!.values.Rest = 1;
    days[0].seal!.flags.Rest = 'not-logged';
    const h = health(...days);
    expect(goodWeek(h, date, 'Pace')).toBe(true);
    expect(goodWeek(h, date, 'Rest')).toBe(false);
  });

  it('a good week needs five of the seven days ending today at die 4', () => {
    const days = [0, 1, 2, 3, 6].map((i) => day(addDays(date, -i), 10));
    expect(goodWeek(health(...days), date, 'Pace')).toBe(true);
    expect(goodWeek(health(...days.slice(0, 4), day(addDays(date, -7), 14)), date, 'Pace')).toBe(false);
  });
});
