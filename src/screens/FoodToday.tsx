import { MaintenanceRead } from './today/MaintenanceRead';
import { FoodPledge } from './Pledge';
import { Fragment, useEffect, useState } from 'react';
import { addDays, weekStart } from '../domain/dates';
import { Field, HUE, LookPage, PageTop } from '../look/Page';
import { EntryInner } from '../sheets/FoodForms';
import { useToast } from '../ui/Toasts';
import { sameAsYesterday, usualFoods } from '../domain/usual';
import { portionFor, valuesFor } from '../domain/foods';
import { fmtDayShort, fmtInt } from '../domain/format';
import { MEAL_NAMES, MEALS, type FoodEntry, type Food as FoodItem, type Meal } from '../domain/types';
import { FoodBar } from './FoodBar';
import { useAllDays, useEntries, useEntriesBetween, useFoods, useSettings, useToday } from '../db/hooks';
import { back, go, openSheet, useRoute } from '../router';
import { lateHeavy, proteinSpread, weekBudget } from '../domain/budgets';
import { addEntries, addEntry, deleteEntry, patchDay } from '../db/actions';
import { dayRings, freeMealsThisWeek } from '../state/derived';
import { phaseLine } from '../domain/phase';
import '../styles/food.css';
import { pourAt, useChange, useTween } from '../ui/motion/motion';


/** Food (board four, "Food, in the maintenance weeks"): the phase, the day's calories as the lead, protein, the meals, Add food. */
export function FoodToday() {
  const { params } = useRoute();
  const today = useToday();
  const date = params.get('d') ?? today;
  const settings = useSettings();
  const days = useAllDays();
  const entries = useEntries(date);
  const ws = weekStart(date);
  const week = useEntriesBetween(ws, addDays(ws, 6));
  const history = useEntriesBetween(addDays(date, -60), date);
  const foods = useFoods();
  if (!settings || !days || !entries || !week || !history || !foods) return <LookPage>{null}</LookPage>;
  // Opened on one meal (from Today): bring it into view.
  return <FoodDay key={date} date={date} today={today} settings={settings} days={days} entries={entries} week={week} history={history} foods={foods} at={params.get('meal')} />;
}

/** The day itself, once everything is loaded (so the bars can remember where they were: O44, Food pours). */
function FoodDay({ date, today, settings, days, entries, week, history, foods, at }: { history: FoodEntry[]; foods: FoodItem[]; at: string | null; date: string; today: string; settings: NonNullable<ReturnType<typeof useSettings>>; days: NonNullable<ReturnType<typeof useAllDays>>; entries: NonNullable<ReturnType<typeof useEntries>>; week: NonNullable<ReturnType<typeof useEntriesBetween>> }) {
  const ws = weekStart(date);

  const [editing, setEditing] = useState<string | null>(null);
  const toast = useToast();
  useEffect(() => {
    if (at) document.getElementById(`meal-${at}`)?.scrollIntoView();
  }, [at]);
  const day = days.find((d) => d.date === date);
  const { totals, targets, rings } = dayRings(settings, date, day, entries);
  const home = settings.homes.find((h) => h.id === day?.home);
  const freeUsed = freeMealsThisWeek(week, date) > 0;
  // The bar runs to a quarter past the top of the aim, rounded up to a thousand; the green part is the aim.
  const scale = Math.max(1000, Math.ceil((targets.kcalMax * 1.25) / 500) * 500);
  const kcalPct = Math.min(totals.kcal / scale, 1) * 100;
  const byMeal = Object.fromEntries(MEALS.map((m) => [m, entries.filter((e) => e.meal === m).reduce((t, e) => t + e.kcal, 0)])) as Record<Meal, number>;
  const proteinLeft = Math.max(0, Math.round(targets.proteinG - totals.protein));
  // Adding food pours the bars past the new mark and they slosh back (motion board two, Food take two).
  const pour = useChange(`food:${date}`, [kcalPct, rings.protein.progress * 100]);
  const pp = useTween(pour.n, 1500);
  const poured = (i: number, to: number) => Math.max(0, Math.min(100, pour.n && pour.from ? pourAt(pour.from[i], to, pp) : to));
  const setDate = (d: string) => go('/food', d === today ? {} : { d }, { replace: true });
  const budget = weekBudget(targets, new Map(days.map((x) => [x.date, x])), week, ws, date);
  const spread = proteinSpread(entries);
  const phase = date === today ? phaseLine(settings.targets, date) : undefined;
  const dParam: Record<string, string> = date !== today ? { d: date } : {};

  const usualOf = (m: Meal) => usualFoods(history, foods, m, date).slice(0, 2);
  const addUsual = async (m: Meal, foodId: string) => {
    const u = usualOf(m).find((x) => x.food.id === foodId)!;
    const v = valuesFor(u.food, u.amount);
    const e = await addEntry({ date, meal: m, at: Date.now(), kind: 'food', foodId, name: u.food.name, amount: u.amount, portion: portionFor(u.food, u.amount), kcal: v.kcal, protein: v.protein });
    toast({ text: `${u.food.name} added to ${MEAL_NAMES[m].toLowerCase()}`, action: { label: 'Undo', run: () => void deleteEntry(e.id) } });
  };
  const repeat = async (m: Meal) => {
    const added = await addEntries(sameAsYesterday(history, m, date, Date.now()));
    toast({ text: `${MEAL_NAMES[m]}: same as yesterday`, action: { label: 'Undo', run: () => added.forEach((e) => void deleteEntry(e.id)) } });
  };

  return (
    <LookPage aim={{ c: '#ffb066', d: '#c0a5ff', at: [0.3, 0.3] }}>
      <PageTop title="Food" sub={date === today ? 'Today' : fmtDayShort(date)} back={() => back('/today')} stick />
      <div className="lk-read">
        <button type="button" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <div>
          <b className="big lit" style={{ '--c': '#ffb066' } as React.CSSProperties}>{fmtInt(totals.kcal)}</b>
          <small>kcal, aim {fmtInt(targets.kcalMin)}–{fmtInt(targets.kcalMax)}{totals.freeMeal ? ', free meal' : ''}</small>
        </div>
        <button type="button" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>›</button>
      </div>
      <div className="lk-pad">
        <FoodBar kcal={totals.kcal} byMeal={byMeal} aimMin={targets.kcalMin} aimMax={targets.kcalMax} scale={scale} fill={poured(0, kcalPct)} />
        <p className="lk-meals-protein"><b>{Math.round(totals.protein)} g protein</b><span>{proteinLeft > 0 ? `${fmtInt(proteinLeft)} g to go` : 'Protein closed'}</span></p>
        <div className={`fd-pro${rings.protein.closed ? ' closed' : ''}`} role="img" aria-label={`Protein ${Math.round(totals.protein)} of ${targets.proteinG} g`}>
          <i style={{ width: `${poured(1, rings.protein.progress * 100)}%` }} />
        </div>
      </div>
      {phase && <p className="lk-pad"><b>{phase.title}</b><small>{phase.line}</small></p>}
      <div className="lk-pair lk-pad">
        <button type="button" className="lk-btn main" style={{ '--c': '#ffb066' } as React.CSSProperties} onClick={() => openSheet('addfood', dParam)}>Add food</button>
        <button type="button" className="lk-btn" onClick={() => openSheet('nightout', dParam)}>Night out</button>
      </div>
      {date === today && <div className="lk-pad"><MaintenanceRead /><FoodPledge date={today} /></div>}

      {MEALS.map((meal) => {
        const es = entries.filter((e) => e.meal === meal);
        const kcal = es.reduce((n, e) => n + e.kcal, 0);
        const protein = es.reduce((n, e) => n + e.protein, 0);
        return (
          <Field key={meal} id={`meal-${meal}`} name={MEAL_NAMES[meal]} hue={HUE.meal} end={<b className="lk-meals-total">{es.length ? `${fmtInt(kcal)} kcal · ${Math.round(protein)} g` : 'Not logged'}</b>}>
            {es.map((e) => (
              <Fragment key={e.id}>
                <button type="button" className="lk-ln" aria-expanded={editing === e.id} onClick={() => setEditing(editing === e.id ? null : e.id)}>
                  <span>{e.name}<small>{e.portion}</small></span>
                  <span className="lk-nums">{fmtInt(e.kcal)} kcal<small>{Math.round(e.protein)} g</small></span>
                </button>
                {editing === e.id && <EntryInner entry={e} food={e.foodId ? foods.find((f) => f.id === e.foodId) : undefined} onDone={() => setEditing(null)} />}
              </Fragment>
            ))}
            {usualOf(meal).filter((u) => !es.some((e) => e.foodId === u.food.id)).map((u) => (
              <button key={u.food.id} type="button" className="lk-ln" aria-label={`Add ${u.food.name} to ${MEAL_NAMES[meal].toLowerCase()}`} onClick={() => void addUsual(meal, u.food.id)}>
                <span>{u.food.name}<small>Usual, {portionFor(u.food, u.amount)}</small></span>
                <span className="lk-plus" aria-hidden="true">+</span>
              </button>
            ))}
            <div className="lk-acts">
              <button type="button" className="lk-btn" aria-label={`Add to ${MEAL_NAMES[meal].toLowerCase()}`} onClick={() => openSheet('addfood', { meal, ...dParam })}>Add</button>
              {!es.length && sameAsYesterday(history, meal, date, 0).length > 0 && <button type="button" className="lk-btn" onClick={() => void repeat(meal)}>Same as yesterday</button>}
              {es.filter((e) => e.kind === 'food' && e.foodId).length >= 2 && <button type="button" className="lk-btn" onClick={() => openSheet('savemeal', { meal, ...dParam })}>Save as a meal</button>}
            </div>
          </Field>
        );
      })}

      <Field name="This week" hue={HUE.night}>
        <p><b>{fmtInt(budget.kcal.left)} kcal left</b><small>About {fmtInt(Math.max(0, budget.kcal.perDayLeft))} a day for the rest of the week</small></p>
        <p className="lk-gap"><b>{fmtInt(Math.max(0, budget.protein.left))} g protein to go</b><small>{budget.protein.left <= 0 ? 'The week is covered' : `About ${fmtInt(budget.protein.perDayLeft)} g a day`}</small></p>
        <small className="lk-gap">{home ? `${home.name}${date === today ? ' today' : ''}. ` : ''}Free meal: {freeUsed ? 'used this week' : 'unused this week'}</small>
        {totals.protein > 0 && (
          <ul className="fd-meals" aria-label="Protein by meal">
            {MEALS.map((m) => (
              <li key={m}>
                <span>{MEAL_NAMES[m]}</span>
                <span className="fd-mbar" aria-hidden="true"><i style={{ width: `${Math.min(100, (spread[m] / Math.max(1, totals.protein)) * 100)}%` }} /></span>
                <b className="tn">{Math.round(spread[m])} g</b>
              </li>
            ))}
          </ul>
        )}
        {totals.protein > 0 && lateHeavy(entries) && <small>Most of today's protein landed after 9 pm. Some of it earlier in the day helps it count for more.</small>}
      </Field>

      <div className="lk-pad">
        <button type="button" className="lk-btn main" style={{ '--c': '#a4f3cd' } as React.CSSProperties} aria-pressed={!!day?.foodDone} onClick={() => void patchDay(date, { foodDone: !day?.foodDone })}>
          {day?.foodDone ? '✓ Day complete' : 'Mark the day complete'}
        </button>
        <small className="lk-gap">{day?.foodDone ? 'Averages use complete days. Press again to undo.' : 'Mark it once everything eaten is in.'}</small>
      </div>
    </LookPage>
  );
}
