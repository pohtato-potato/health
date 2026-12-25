import { MaintenanceRead } from './today/MaintenanceRead';
import { FoodPledge } from './Pledge';
import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { addDays, parseDay, weekStart } from '../domain/dates';
import { Field, HUE, LookPage } from '../look/Page';
import { EntryInner } from '../sheets/FoodForms';
import { useToast } from '../ui/Toasts';
import { DayPick } from '../ui/DateChip';
import { Icon } from '../ui/Icon';
import { sameAsYesterday, usualFoods } from '../domain/usual';
import { mealForTime, portionFor, recentFoodIds, valuesFor } from '../domain/foods';
import { usualsFor } from '../domain/usuals';
import { placeFor } from '../domain/places';
import { fmtDayMonth, fmtDayShort, fmtInt } from '../domain/format';
import { MEAL_NAMES, MEALS, type FoodEntry, type Food as FoodItem, type Meal } from '../domain/types';
import { FoodJar } from './FoodBar';
import { QuickKcalForm, type QuickKcal } from '../sheets/QuickKcalForm';
import { Chevron, MEAL_COLOUR, PickMeal } from '../sheets/logArt';
import { useAllDays, useEntries, useEntriesBetween, useFoods, useSettings, useToday } from '../db/hooks';
import { back, go, openSheet, useRoute } from '../router';
import { lateHeavy, proteinSpread, weekBudget } from '../domain/budgets';
import { addEntries, addEntry, deleteEntry, patchDay } from '../db/actions';
import { dayRings, freeMealsThisWeek } from '../state/derived';
import { phaseLine } from '../domain/phase';
import { okToAdd } from '../ui/doubleTap';
import '../styles/food.css';
import '../look/forms.css';
import '../sheets/logs.css';


/** Food (board 5, "Food today"): the jar that fills with the day's meals, one box to log from, then the day by meal. */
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
  return <FoodDay key={date} date={date} today={today} settings={settings} days={days} entries={entries} week={week} history={history} foods={foods} at={params.get('meal')} />;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The day itself, once everything is loaded. */
function FoodDay({ date, today, settings, days, entries, week, history, foods, at }: { history: FoodEntry[]; foods: FoodItem[]; at: string | null; date: string; today: string; settings: NonNullable<ReturnType<typeof useSettings>>; days: NonNullable<ReturnType<typeof useAllDays>>; entries: NonNullable<ReturnType<typeof useEntries>>; week: NonNullable<ReturnType<typeof useEntriesBetween>> }) {
  const ws = weekStart(date);

  const [editing, setEditing] = useState<string | null>(null);
  const [meal, setMeal] = useState<Meal>(MEALS.includes(at as Meal) ? (at as Meal) : mealForTime());
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<'num' | 'new' | null>(null);
  const [all, setAll] = useState(false);
  const box = useRef<HTMLElement>(null);
  const toast = useToast();
  useEffect(() => {
    // From Today: a meal with food opens at that food; "Add" on an empty one opens at the box, with the meal chosen.
    if (at) (entries.some((e) => e.meal === at) ? document.getElementById(`meal-${at}`) : box.current)?.scrollIntoView();
  }, [at]);
  const day = days.find((d) => d.date === date);
  const { totals, targets } = dayRings(settings, date, day, entries);
  const home = settings.homes.find((h) => h.id === day?.home);
  const freeUsed = freeMealsThisWeek(week, date) > 0;
  const byMeal = Object.fromEntries(MEALS.map((m) => [m, entries.filter((e) => e.meal === m).reduce((t, e) => t + e.kcal, 0)])) as Record<Meal, number>;
  const proteinLeft = Math.max(0, Math.round(targets.proteinG - totals.protein));
  const setDate = (d: string) => go('/food', d === today ? {} : { d }, { replace: true });
  const budget = weekBudget(targets, new Map(days.map((x) => [x.date, x])), week, ws, date);
  const spread = proteinSpread(entries);
  const phase = date === today ? phaseLine(settings.targets, date) : undefined;
  const dParam: Record<string, string> = date !== today ? { d: date } : {};
  const mealName = MEAL_NAMES[meal].toLowerCase();

  // The list in the box: what this meal usually is, then what was eaten lately, then the rest of your foods.
  const live = foods.filter((f) => !f.archived);
  const amounts = new Map(usualFoods(history, foods, meal, date).map((u) => [u.food.id, u.amount]));
  const dayMap = new Map(days.map((d) => [d.date, d]));
  const usuals = usualsFor(meal, placeFor(day, settings).id, parseDay(date).getDay(), history, live, dayMap, date);
  const recent = recentFoodIds(history, 15).map((id) => live.find((f) => f.id === id)).filter((f): f is FoodItem => !!f);
  const ordered = [...new Set([...usuals, ...recent, ...[...live].sort((a, b) => a.name.localeCompare(b.name))])];
  const q = query.trim().toLowerCase();
  const matches = q ? ordered.filter((f) => f.name.toLowerCase().includes(q)) : ordered;
  const shown = q || all ? matches : matches.slice(0, 5);
  const noteOf = (f: FoodItem) => (usuals.includes(f) ? ', a usual' : recent.includes(f) ? ', recent' : '');
  const amountOf = (f: FoodItem) => amounts.get(f.id) ?? f.defaultAmount;

  const addFood = async (f: FoodItem) => {
    if (!(await okToAdd({ date, foodId: f.id, name: f.name }))) return;
    const a = amountOf(f);
    const v = valuesFor(f, a);
    const e = await addEntry({ date, meal, at: Date.now(), kind: 'food', foodId: f.id, name: f.name, amount: a, portion: portionFor(f, a), kcal: v.kcal, protein: v.protein });
    setQuery('');
    toast({ text: `${f.name} added to ${mealName}`, action: { label: 'Undo', run: () => void deleteEntry(e.id) } });
  };
  const quickAdd = async (n: QuickKcal) => {
    if (!(await okToAdd({ date, name: n.name }))) return;
    const unknown = n.protein === 'unknown';
    const e = await addEntry({ date, meal, at: Date.now(), kind: 'quick', name: n.name, portion: 'Estimate', kcal: n.kcal, protein: unknown ? 0 : (n.protein as number), ...(unknown ? { proteinUnknown: true } : {}) });
    setPanel(null);
    toast({ text: `${e.name} · ${fmtInt(e.kcal)} kcal`, sub: `Added to ${mealName}`, action: { label: 'Undo', run: () => void deleteEntry(e.id) } });
  };
  const yesterday = sameAsYesterday(history, meal, date, 0);
  const repeat = async () => {
    const added = await addEntries(sameAsYesterday(history, meal, date, Date.now()));
    toast({ text: `${MEAL_NAMES[meal]}: same as yesterday`, action: { label: 'Undo', run: () => added.forEach((e) => void deleteEntry(e.id)) } });
  };
  const addTo = (m: Meal) => {
    setMeal(m);
    setQuery('');
    setPanel(null);
    box.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    box.current?.querySelector<HTMLInputElement>('.tlg-q')?.focus({ preventScroll: true });
  };

  // The week as bars: what each day holds, and a dashed outline at the aim where there is nothing yet.
  const bars = WEEKDAYS.map((name, i) => {
    const d = addDays(ws, i);
    const es = week.filter((e) => e.date === d);
    return { d, name, kcal: es.length ? es.reduce((n, e) => n + e.kcal, 0) : undefined };
  });
  const tallest = Math.max(targets.kcalMax * 1.18, ...bars.map((b) => b.kcal ?? 0));
  const barH = (v: number) => (v / tallest) * 92;

  return (
    <LookPage className="lk-form tlg tlg-foodpg" aim={{ c: '#ffb066', d: '#c0a5ff', at: [0.3, 0.3] }}>
      <header className="tlg-dayhd">
        <button type="button" className="lk-btn" aria-label="Back" onClick={() => back('/today')}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <h1>Food</h1>
      </header>
      <div className="tlg-dayrow">
        <button type="button" className="lk-btn tlg-step" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>‹</button>
        <DayPick className="lk-btn daypick" value={date} max={today} onChange={setDate} label={`Pick a day, showing ${date === today ? 'today' : fmtDayShort(date)}`}>
          <Icon name="calendar" size={20} stroke={1.8} />
          <span>{date === today ? 'Today' : fmtDayShort(date)}</span>
        </DayPick>
        <button type="button" className="lk-btn tlg-step" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>›</button>
      </div>

      <div className="tlg-hero">
        <FoodJar kcal={totals.kcal} byMeal={byMeal} aimMin={targets.kcalMin} aimMax={targets.kcalMax} protein={totals.protein} proteinAim={targets.proteinG} />
        <div>
          <div className="tlg-n">
            <b className="big lit" style={{ '--c': '#ffb066' } as CSSProperties}>{fmtInt(totals.kcal)}</b> kcal
            <p>{totals.kcal < targets.kcalMin ? `${fmtInt(targets.kcalMin - totals.kcal)} kcal to the aim` : totals.kcal <= targets.kcalMax ? 'Inside the aim' : `${fmtInt(totals.kcal - targets.kcalMax)} kcal over the aim`}</p>
            <small>Aim {fmtInt(targets.kcalMin)} to {fmtInt(targets.kcalMax)}{totals.freeMeal ? ', free meal' : ''}</small>
          </div>
          <div className="tlg-n pro">
            <b className="big lit" style={{ '--c': '#c0a5ff' } as CSSProperties}>{Math.round(totals.protein)}</b> g protein
            <p>{proteinLeft > 0 ? `${fmtInt(proteinLeft)} g protein to go` : 'Protein closed'}</p>
          </div>
        </div>
      </div>

      <section className="tlg-box" ref={box} aria-label="Log food">
        <PickMeal meal={meal} onChange={setMeal} />
        <input className="tlg-in tlg-q" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPanel(null); }} placeholder="Search your foods" aria-label={`Search your foods, to log to ${mealName}`} autoComplete="off" />
        <div className="tlg-ways">
          <button type="button" className="lk-btn" aria-pressed={panel === 'num'} onClick={() => setPanel(panel === 'num' ? null : 'num')}>Just numbers</button>
          <button type="button" className="lk-btn" disabled={!yesterday.length} onClick={() => void repeat()}>Same as yesterday</button>
          <button type="button" className="lk-btn" aria-pressed={panel === 'new'} onClick={() => setPanel(panel === 'new' ? null : 'new')}>New food</button>
        </div>
        {panel === 'num' && <QuickKcalForm onAdd={(n) => void quickAdd(n)} autoFocus />}
        {panel === 'new' && (
          <div className="tlg-panel">
            <button type="button" className="lk-btn tlg-wide" onClick={() => openSheet('food-new', { meal, ...(query.trim() ? { name: query.trim() } : {}), ...dParam })}>Create a food</button>
            <button type="button" className="lk-btn tlg-wide" onClick={() => openSheet('label', { meal, ...dParam })}>From a label</button>
          </div>
        )}
        {!panel && (
          <div className="tlg-res">
            {shown.map((f) => {
              const a = amountOf(f);
              const v = valuesFor(f, a);
              return (
                <div key={f.id} className="tlg-food">
                  <button type="button" className="tlg-plus" aria-label={`Add ${f.name} to ${mealName}`} onClick={() => void addFood(f)}><i aria-hidden="true">+</i></button>
                  <button type="button" className="tlg-fname" aria-label={`Change the amount of ${f.name} before adding`} onClick={() => openSheet('addfood', { meal, food: f.id, ...dParam })}>
                    <span>{f.name}<small>{portionFor(f, a)}{q ? '' : noteOf(f)}</small></span>
                    <span className="tlg-num">{fmtInt(v.kcal)}<small>{Math.round(v.protein)} g protein</small></span>
                  </button>
                </div>
              );
            })}
            {!matches.length && <p className="tlg-none">{q ? `No saved food called “${query.trim()}”. Use New food or Just numbers.` : 'No saved foods yet. Use New food or Just numbers.'}</p>}
          </div>
        )}
        {!panel && !q && matches.length > 5 && <button type="button" className="lk-btn tlg-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Fewer foods' : 'More of your foods'}</button>}
        <button type="button" className="lk-btn tlg-more" onClick={() => openSheet('addfood', { meal, ...dParam })}>Plates, saved meals and more</button>
      </section>

      {date === today && <div className="tlg-pad"><MaintenanceRead /><FoodPledge date={today} /></div>}
      {phase && <p className="tlg-pad"><b>{phase.title}</b><small>{phase.line}</small></p>}

      <Field name={date === today ? 'Today so far' : 'That day'} hue={HUE.meal}>
        {MEALS.map((m) => {
          const es = entries.filter((e) => e.meal === m);
          const kcal = es.reduce((n, e) => n + e.kcal, 0);
          const protein = es.reduce((n, e) => n + e.protein, 0);
          return (
            <div key={m} id={`meal-${m}`}>
              {!es.length ? (
                <div className="tlg-mh empty">
                  <h3 style={{ color: MEAL_COLOUR[m] }}>{MEAL_NAMES[m]}</h3>
                  <span>Not logged</span>
                  <button type="button" className="lk-btn" aria-label={`Add to ${MEAL_NAMES[m].toLowerCase()}`} onClick={() => addTo(m)}>Add</button>
                </div>
              ) : (
                <div className="tlg-mh">
                  <h3 style={{ color: MEAL_COLOUR[m] }}>{MEAL_NAMES[m]}</h3>
                  <b>{fmtInt(kcal)} kcal · {Math.round(protein)} g</b>
                </div>
              )}
              {es.map((e) => (
                <Fragment key={e.id}>
                  <button type="button" className="lk-ln" aria-expanded={editing === e.id} onClick={() => setEditing(editing === e.id ? null : e.id)}>
                    <span>{e.name}<small>{e.portion}{e.kind === 'free' ? ', free meal' : ''}</small></span>
                    <span className="tlg-num">{fmtInt(e.kcal)} kcal<small>{e.proteinUnknown ? 'protein not known' : `${Math.round(e.protein)} g protein`}</small></span>
                    <span className="tlg-chev"><Chevron /></span>
                  </button>
                  {editing === e.id && <div className="lk-body tlg-edit"><EntryInner entry={e} food={e.foodId ? foods.find((f) => f.id === e.foodId) : undefined} onDone={() => setEditing(null)} /></div>}
                </Fragment>
              ))}
              {es.filter((e) => e.kind === 'food' && e.foodId).length >= 2 && <button type="button" className="lk-btn tlg-wide" onClick={() => openSheet('savemeal', { meal: m, ...dParam })}>Save {MEAL_NAMES[m].toLowerCase()} as a meal</button>}
            </div>
          );
        })}
      </Field>

      <Field name="This week" hue={HUE.night} end={<small>{fmtDayMonth(ws)} to {fmtDayMonth(addDays(ws, 6))}</small>}>
        <svg className="tlg-ch tlg-bars" viewBox="0 0 354 124" role="img" aria-label={`Calories by day this week: ${bars.map((b) => `${b.name} ${b.kcal === undefined ? 'nothing logged' : fmtInt(b.kcal)}`).join(', ')}`}>
          {bars.map((b, i) => (
            <g key={b.d}>
              {b.kcal !== undefined
                ? <rect x={i * 50 + 8} y={96 - barH(b.kcal)} width="34" height={barH(b.kcal)} rx="8" fill={b.d === date ? '#ffd9ae' : '#d98d45'} />
                : <rect x={i * 50 + 9} y={96 - barH(targets.kcalMin)} width="32" height={barH(targets.kcalMin)} rx="8" fill="none" stroke="#d9b48e" strokeWidth="2" strokeDasharray="5 5" />}
              <text x={i * 50 + 25} y="119" textAnchor="middle" fill={b.d === date ? '#fff' : '#d5e0e8'} fontSize="19" fontWeight={b.d === date ? 800 : 600}>{b.name}</text>
            </g>
          ))}
        </svg>
        <p className="lk-gap"><b>{fmtInt(budget.kcal.left)} kcal left</b><small>About {fmtInt(Math.max(0, budget.kcal.perDayLeft))} a day for the rest of the week</small></p>
        <p className="lk-gap"><b>{fmtInt(Math.max(0, budget.protein.left))} g protein to go</b><small>{budget.protein.left <= 0 ? 'The week is covered' : `About ${fmtInt(budget.protein.perDayLeft)} g a day`}</small></p>
        <small className="lk-gap">{home ? `${home.name}${date === today ? ' today' : ''}. ` : ''}Free meal: {freeUsed ? 'used this week' : 'unused this week'}</small>
        {totals.protein > 0 && (
          <ul className="tlg-meals" aria-label="Protein by meal">
            {MEALS.map((m) => (
              <li key={m}>
                <span>{MEAL_NAMES[m]}</span>
                <span aria-hidden="true"><i style={{ width: `${Math.min(100, (spread[m] / Math.max(1, totals.protein)) * 100)}%` }} /></span>
                <b>{entries.some((e) => e.meal === m) ? `${Math.round(spread[m])} g` : 'Not logged'}</b>
              </li>
            ))}
          </ul>
        )}
        {totals.protein > 0 && lateHeavy(entries) && <small>Most of today's protein landed after 9 pm. Some of it earlier in the day helps it count for more.</small>}
      </Field>

      <div className="tlg-pad tlg-two">
        <button type="button" className="lk-btn" onClick={() => openSheet('nightout', dParam)}>Night out</button>
        <button type="button" className="lk-btn" onClick={() => openSheet('free', dParam)}>{freeUsed ? 'Free meal, used' : 'Free meal, unused'}</button>
      </div>

      <div className="tlg-pad">
        <button type="button" className="lk-btn main" style={{ '--c': '#a4f3cd' } as CSSProperties} aria-pressed={!!day?.foodDone} onClick={() => void patchDay(date, { foodDone: !day?.foodDone })}>
          {day?.foodDone ? '✓ Day complete' : 'Mark the day complete'}
        </button>
        <small className="lk-gap">{day?.foodDone ? 'Averages use complete days. Press again to undo.' : 'Mark it once everything eaten is in.'}</small>
      </div>
    </LookPage>
  );
}
