/** Drinks calendar: a count on days with drinks, 0 for days logged as none, blank when not logged. */
import { useState } from 'react';
import { patchDay } from '../../db/actions';
import { addDays, dayRange, weekday, type DayKey } from '../../domain/dates';
import { fmtDayShort } from '../../domain/format';
import { monthLabel } from '../../domain/goTo';
import { drinksAnswer } from '../../domain/trackRules';
import { Field } from '../../look/Page';
import { openSheet } from '../../router';
import { useYou } from './data';
import { Ln, Loading, YouPage } from './kit';

const shift = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export function DrinksPage() {
  const you = useYou();
  const [back, setBack] = useState(0);
  const [sel, setSel] = useState<DayKey>();
  if (!you) return <Loading />;
  const month = shift(you.today.slice(0, 7), -back);
  const days = dayRange(`${month}-01`, addDays(`${month}-28`, 6)).filter((d) => d.startsWith(month));
  const dayBy = new Map(you.days.map((d) => [d.date, d]));
  const answer = (d: DayKey) => drinksAnswer(d, dayBy.get(d), you.entries);
  const withDrinks = days.filter((d) => typeof answer(d) === 'number').length;
  const none = days.filter((d) => answer(d) === 'none').length;
  const at = sel && sel.startsWith(month) ? sel : back ? days[days.length - 1] : you.today;
  const a = answer(at);
  const first = [...you.entries.filter((e) => e.kind === 'drink').map((e) => e.date), you.start].sort()[0];

  return (
    <YouPage title="Drinks calendar" sub="Logged quietly, no rings">
      <Field name={monthLabel(month)} hue="#ffdc93">
        <div className="lk-acts">
          <button type="button" className="lk-btn" disabled={`${month}-01` <= first} onClick={() => setBack(back + 1)}>Earlier month</button>
          <button type="button" className="lk-btn" disabled={back === 0} onClick={() => setBack(back - 1)}>Later month</button>
        </div>
        <div className="yo-cal">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => <small key={i} aria-hidden="true">{w}</small>)}
          {Array.from({ length: weekday(days[0]) }, (_, i) => <span key={`p${i}`} />)}
          {days.map((d) => {
            const x = answer(d);
            return (
              <button key={d} type="button" disabled={d > you.today} aria-pressed={d === at} className={typeof x === 'number' ? 'has' : undefined} aria-label={`${fmtDayShort(d)}: ${typeof x === 'number' ? `${x} drink${x === 1 ? '' : 's'}` : x === 'none' ? 'none' : 'not logged'}`} onClick={() => setSel(d)}>
                <span>{Number(d.slice(8))}</span>
                <b>{typeof x === 'number' ? x : x === 'none' ? '0' : ''}</b>
              </button>
            );
          })}
        </div>
        <Ln name="Days with drinks" value={withDrinks} />
        <Ln name="Days logged as none" value={none} />
        <p className="yo-p yo-soft">Blank days are not logged. They are never counted as none.</p>
      </Field>
      <div className="lk-pad">
        <h3>{fmtDayShort(at)}: {typeof a === 'number' ? `${a} drink${a === 1 ? '' : 's'}` : a === 'none' ? 'none' : 'not logged'}</h3>
        <button type="button" className="lk-btn main wide" onClick={() => openSheet('drink', at === you.today ? {} : { d: at })}>Add drinks</button>
        {typeof a !== 'number' && <button type="button" className="lk-btn wide" aria-pressed={a === 'none'} onClick={() => void patchDay(at, { noDrinks: a !== 'none' })}>{a === 'none' ? 'Undo: not none' : 'No drinks that day'}</button>}
      </div>
    </YouPage>
  );
}
