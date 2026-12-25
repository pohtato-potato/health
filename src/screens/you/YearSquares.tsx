/** One square a day. Brighter means more rings closed; an outline is a day with nothing logged. */
import { dayRange, type DayKey } from '../../domain/dates';
import { dayRings } from '../../state/derived';
import type { useYou } from './data';

const SHADE = ['#2b4256', '#2f6f9f', '#3fa6c4', '#e2fff2'];

export function YearSquares({ you }: { you: NonNullable<ReturnType<typeof useYou>> }) {
  const dayBy = new Map(you.days.map((d) => [d.date, d]));
  const food = new Map<DayKey, typeof you.entries>();
  for (const e of you.entries) food.set(e.date, [...(food.get(e.date) ?? []), e]);
  const cells = dayRange(you.start, you.today).map((d) => {
    const day = dayBy.get(d);
    if (!food.has(d) && day?.steps === undefined) return undefined;
    return dayRings(you.settings, d, day, food.get(d) ?? []).rings.closed;
  });
  const count = (n: number | undefined) => cells.filter((c) => c === n).length;
  return (
    <>
      <div className="yo-squares" role="img" aria-label={`Rings closed each day. ${[0, 1, 2, 3].map((r) => `${count(r)} days with ${r}`).join(', ')}, ${count(undefined)} not logged.`}>
        {cells.map((c, i) => <i key={i} style={c === undefined ? undefined : { background: SHADE[c], borderColor: SHADE[c] }} />)}
      </div>
      <p className="yo-p yo-soft">One square a day. Brighter means more rings closed. Outline means not logged.</p>
    </>
  );
}
