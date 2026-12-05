import { addDays, type DayKey } from '../../domain/dates';
import { oldSelfFrom2, type MonthData, type OldSelf } from '../pyramid/oldSelves';

export function foundingOn(date: DayKey, months: MonthData[], founded: string[]): OldSelf | undefined {
  if (date.slice(8) !== '01') return undefined;
  const month = addDays(date, -1).slice(0, 7);
  if (founded.includes(month)) return undefined;
  const data = months.find((m) => m.month === month);
  return data && oldSelfFrom2(data, `new:${month}`);
}
