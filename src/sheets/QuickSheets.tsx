import '../look/forms.css';
import { useEffect, useState } from 'react';
import { addDays, atOn, dayKey, weekStart } from '../domain/dates';
import { fmtDayMonth, fmtInt, fmtTime, weekdayName } from '../domain/format';
import { DRINKS, FREE_MEAL_SIZES, mealForTime } from '../domain/foods';
import type { ChecklistItem, Meal } from '../domain/types';
import { addEntry, bump, deleteEntry, deleteMeasurement, patchDay, patchSettings, saveMeasurement, setMissed, setSteps, setTick } from '../db/actions';
import { uid } from '../db/db';
import { isLateTick, slotStatus, slotTime } from '../domain/checklist';
import { Check } from '../ui/Check';
import { stepsGoal } from '../domain/rings';
import { useAllDays, useEntriesBetween, useMeasurements, useSettings, useToday } from '../db/hooks';
import { closeSheet, go } from '../router';
import { TimeTile } from '../ui/controls';
import { DrinkShelf } from './DrinkShelf';
import { Dial } from '../look/Dial';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toasts';
import { dayRings, freeMealSaved } from '../state/derived';
import { isEased, placeFor } from '../domain/places';
import { prefOn } from '../domain/types';
import { MealPicker } from './FoodForms';
import { DateChip, useLogDate } from '../ui/DateChip';
import { courseOn } from '../domain/medicines';
import { undoEdit } from '../db/edits';

export function StepsSheet() {
  const settings = useSettings();
  const today = useToday();
  const days = useAllDays();
  const [date, setDate] = useLogDate();
  if (!settings || !days) return <Sheet title="Steps">{null}</Sheet>;
  const day = days.find((d) => d.date === date);
  return <StepsForm key={date} date={date} today={today} initial={day?.steps} treadmill={day?.cardioSteps} imported={!!day?.bridgeSteps} at={day?.stepsAt} target={stepsGoal(dayRings(settings, date, day, []).targets, isEased(day, placeFor(day, settings)))} loop={settings.loopSteps} outdoors={!!day?.outdoors} onDate={setDate} />;
}

const STEPS_AIM = { c: '#a4f3cd', d: '#94cdff', at: [0.5, 0.45] as [number, number] };
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'];

/** Steps: the ring opens, and a keypad under it takes the total so far, or an amount to add to it. */
function StepsForm({ date, today, initial, treadmill, imported, at, target, loop, outdoors: wasOutdoors, onDate }: { date: string; today: string; initial?: number; treadmill?: number; imported?: boolean; at?: number; target: number; loop?: number; outdoors: boolean; onDate: (d: string) => void }) {
  const toast = useToast();
  const [raw, setRaw] = useState('');
  const [adding, setAdding] = useState(false);
  const [more, setMore] = useState(false);
  const [estimate, setEstimate] = useState<boolean | undefined>(undefined);
  const [outdoors, setOutdoors] = useState(wasOutdoors);
  const [correct, setCorrect] = useState(false);
  const steps = raw === '' ? undefined : Number(raw) + (adding ? initial ?? 0 : 0);
  const shown = steps ?? initial ?? 0;
  // A number exactly at the target, or a round thousand, is usually typed from memory.
  const looksTyped = !adding && steps !== undefined && steps > 0 && (steps === target || steps % 1000 === 0);
  const estimated = estimate ?? looksTyped;
  // A running total: a lower number keeps the earlier count unless it was a mistake (G g-steps).
  const lower = !imported && steps !== undefined && initial !== undefined && steps < initial;
  const tooMany = steps !== undefined && steps > 100000;
  const press = (k: string) => setRaw((r) => (k === 'del' ? r.slice(0, -1) : (r + k).replace(/^0+(?=\d)/, '').slice(0, 6)));
  const changed = outdoors !== wasOutdoors;
  const save = async () => {
    if (tooMany) return;
    if (steps === undefined) {
      if (!changed) return;
      await patchDay(date, { outdoors });
      closeSheet();
      return;
    }
    const editId = await setSteps(date, steps, date < today, estimated, lower && correct);
    if (changed) await patchDay(date, { outdoors });
    closeSheet();
    const left = target - steps;
    const undo = { label: 'Undo', run: () => void undoEdit(editId) };
    const kept = lower && !correct ? initial! : steps;
    if (kept !== steps) {
      toast({ text: `Kept ${fmtInt(kept)} steps`, sub: 'The higher count stays. Say it was a mistake to lower it.', action: undo });
      return;
    }
    toast(left <= 0 ? { kicker: 'Steps ring closed', text: `${fmtInt(steps)} steps`, tone: 'sage', action: undo } : { text: `Steps saved: ${fmtInt(steps)}, ${fmtInt(left)} to go`, action: undo });
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) void save();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  const say = tooMany ? 'That is more than 100,000. Check the number.' : lower && !correct ? `Lower than ${fmtInt(initial!)}. The higher count stays.` : shown >= target ? 'Closes your steps ring' : `${fmtInt(target - shown)} to go`;
  return (
    <Sheet title="Steps" sub={imported ? 'Apple Health, by Health Bridge' : date === today ? 'Today, from Samsung Health' : fmtDayMonth(date)} page={STEPS_AIM}>
      <DateChip value={date} onChange={onDate} />
      <div className="lk-ringlog">
        <Dial solo={2} rings={['Calories', 'Protein', 'Steps', 'Sleep'].map((label, i) => ({ label, progress: i === 2 ? shown / target : 0, closed: i === 2 && shown >= target, colour: '#a4f3cd', text: i === 2 ? fmtInt(shown) : '' }))} />
        <div className="mid"><span>Steps</span><b className="big lit">{fmtInt(shown)}</b></div>
      </div>
      <p className="lk-center" role="status">{say}</p>
      <div className="lk-padbox">
        {initial !== undefined && !more && (
          <div className="lk-pair" role="group" aria-label="How to count">
            <button type="button" className="lk-btn" aria-pressed={!adding} onClick={() => setAdding(false)}>Total so far</button>
            <button type="button" className="lk-btn" aria-pressed={adding} onClick={() => setAdding(true)}>Add to {fmtInt(initial)}</button>
          </div>
        )}
        {more && (
          <div className="lk-pair" role="group" aria-label="Details">
            <button type="button" className="lk-btn" aria-pressed={estimated} onClick={() => setEstimate(!estimated)}>{estimated ? '✓ ' : ''}An estimate</button>
            <button type="button" className="lk-btn" aria-pressed={outdoors} onClick={() => setOutdoors(!outdoors)}>{outdoors ? '✓ ' : ''}Some outdoors</button>
          </div>
        )}
        {lower && <button type="button" className="lk-btn" aria-pressed={correct} onClick={() => setCorrect(!correct)}>{correct ? '✓ ' : ''}The {fmtInt(initial!)} was a mistake</button>}
        <div className="lk-keys">
          {KEYS.map((k) => <button key={k} type="button" className="lk-btn" aria-label={k === 'del' ? 'Delete the last digit' : k} onClick={() => press(k)}>{k === 'del' ? '⌫' : k}</button>)}
        </div>
        <div className="lk-padfoot lk-foot">
          <button type="button" className="lk-btn" aria-expanded={more} onClick={() => setMore(!more)}>Details</button>
          <button type="button" className="lk-btn main" disabled={tooMany || (steps === undefined && !changed)} onClick={() => void save()}>{steps === undefined ? (changed ? 'Save' : adding ? 'Type the steps to add' : 'Type your steps') : `Save ${fmtInt(steps)} steps`}</button>
        </div>
        <small>
          {initial !== undefined && at ? `Last saved ${fmtInt(initial)} at ${fmtTime(at)}. ` : ''}
          {loop && shown ? `About ${fmtInt(Math.round(shown / loop))} laps of your loop. ` : ''}
          {treadmill ? `Includes ${fmtInt(treadmill)} from the treadmill. ` : ''}
          Aim: {fmtInt(target)}.
        </small>
      </div>
    </Sheet>
  );
}

export function ChecklistSheet() {
  const settings = useSettings();
  const today = useToday();
  const days = useAllDays();
  const [date, setDate] = useLogDate();
  const [late, setLate] = useState<string | null>(null);
  const [other, setOther] = useState<number | undefined>();
  const [editing, setEditing] = useState<string | null>(null);
  if (!settings || !days) return <Sheet title="Checklist">{null}</Sheet>;
  const day = days.find((d) => d.date === date);
  const items = settings.checklist.filter((i) => i.active);

  const saveItems = (next: ChecklistItem[]) => patchSettings((s) => ({ checklist: s.checklist.map((i) => next.find((n) => n.id === i.id) ?? i).concat(next.filter((n) => !s.checklist.some((i) => i.id === n.id))) }));
  const tick = (key: string, slot: string, on: boolean) => {
    if (on && isLateTick(date, slotTime(slot, settings, day), Date.now())) {
      // A batch of ticks at night is a record, not the dose time: default to the planned time.
      void setTick(date, key, true, atOn(date, slotTime(slot, settings, day)), Date.now());
      setLate(key);
      setOther(undefined);
      return;
    }
    setLate(null);
    void setTick(date, key, on);
  };


  return (
    <Sheet title="Checklist" sub={date === today ? 'Today' : fmtDayMonth(date)} page={{ c: '#93f0c8', d: '#6c8cff', at: [0.4, 0.2] }} className="lk-form">
      <DateChip value={date} onChange={setDate} />
      {items.length === 0 && <div className="t14 q lh">Nothing on your checklist yet. Add a supplement or medicine below.</div>}
      {items.map((item) => {
        const on = courseOn(date, item);
        // A course that has ended (its last change has no times) is off the checklist.
        if (!on.length && item.med?.courses?.some((c) => c.from <= date)) return null;
        const slots = on.length ? on : ['Daily'];
        return (
          <div key={item.id} className="panel col" style={{ gap: 0 }}>
            <div className="row base" style={{ paddingBottom: 6 }}>
              {editing === item.id ? (
                <input
                  className="field inline-name"
                  defaultValue={item.name}
                  aria-label="Item name"
                  spellCheck
                  autoCapitalize="sentences"
                  autoFocus
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== item.name) void saveItems([{ ...item, name: v }]);
                    setEditing(null);
                  }}
                />
              ) : (
                <button type="button" className="t16 tap44" style={{ textAlign: 'left', minHeight: 36 }} onClick={() => setEditing(item.id)} aria-label={`Rename ${item.name}`}>
                  {item.name}
                </button>
              )}
              {item.med?.dose && <span className="t12 q">{item.med.dose}</span>}
            </div>
            {slots.map((slot, n) => {
              const key = `${item.id}:${n}`;
              const st = slotStatus(day, key);
              const planned = slotTime(slot, settings, day);
              const due = atOn(date, planned);
              return (
                <div key={key} className="col" style={{ borderTop: '1px solid var(--divider)' }}>
                  <div className="row" style={{ gap: 8, minHeight: 52 }}>
                    <Check checked={st.kind === 'taken'} missed={st.kind === 'missed'} onChange={(on) => tick(key, slot, on)} label={slot} detail={st.kind === 'taken' ? `taken ${fmtTime(st.at)}${st.late ? ' · recorded late' : ''}` : st.kind === 'missed' ? 'missed' : due > Date.now() ? `due ${fmtTime(due)}` : 'not logged'} />
                    <button type="button" className={`chip sm${st.kind === 'missed' ? ' on' : ''}`} aria-pressed={st.kind === 'missed'} onClick={() => void setMissed(date, key, st.kind !== 'missed')}>
                      Missed
                    </button>
                  </div>
                  {late === key && (
                    <div className="notice" role="group" aria-label="When did you take it?">
                      <div className="t14">Recorded late, so it's saved at the planned {fmtTime(due)}. Taken at another time?</div>
                      <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-start', marginTop: 8 }}>
                        <button type="button" className="chip sm on" onClick={() => setLate(null)}>
                          At {fmtTime(due)}
                        </button>
                        <button type="button" className="chip sm" onClick={() => { setLate(null); void setTick(date, key, true); }}>
                          Just now
                        </button>
                      </div>
                      <div className="row" style={{ gap: 8, marginTop: 8, width: '100%' }}>
                        <TimeTile label="Other time" minutes={other} onChange={setOther} />
                        <button type="button" className="btn" disabled={other === undefined} onClick={() => { setLate(null); void setTick(date, key, true, atOn(date, other!), Date.now()); }}>
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn ghost grow" onClick={() => saveItems([{ id: uid(), name: 'New item', slots: ['Morning'], active: true }])}>
          Add an item
        </button>
        <button type="button" className="btn ghost grow" onClick={() => go('/medicines')}>
          Schedule in Medicines
        </button>
      </div>
      <div className="t12 d lh">No streaks or confetti here. It's a plain record you can show your doctor.</div>
    </Sheet>
  );
}

const KINDS = [
  { k: 'waistRelaxed', name: 'Relaxed', how: 'Stand normally, breathe out and let the stomach go. Waist-to-height uses this one.', start: 34 },
  { k: 'waistStanding', name: 'Tucked', how: 'Stomach tucked in. Keeps the older trend line going.', start: 32 },
  { k: 'waistSlouched', name: 'Slouched', how: 'Sit back and slouch.', start: 36 },
  { k: 'shoulders', name: 'Shoulders', how: 'Round the widest point.', start: 44 },
] as const;
type Kind = (typeof KINDS)[number]['k'];

export function WaistSheet() {
  const measurements = useMeasurements();
  const [date, setDate] = useLogDate();
  const toast = useToast();
  const [kind, setKind] = useState<Kind>('waistRelaxed');
  const [v, setV] = useState<Partial<Record<Kind, number>>>({});
  if (!measurements) return <Sheet title="Waist" page={WAIST_AIM}>{null}</Sheet>;
  const sorted = [...measurements].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
  const latest = (k: Kind) => [...sorted].reverse().find((m) => m[k] !== undefined);
  const now = KINDS.find((x) => x.k === kind)!;
  const last = latest(kind);
  const base = last?.[kind] ?? now.start;
  const value = v[kind];
  const set = (n: number | undefined) => setV((x) => ({ ...x, [kind]: n }));
  const step = (by: number) => set(Math.round(((value ?? base) + by) * 10) / 10);
  const history = sorted.filter((m) => m[kind] !== undefined).slice(-12);

  const save = async () => {
    const m = await saveMeasurement({ date, ...v });
    closeSheet();
    const first = KINDS.find((x) => v[x.k] !== undefined)!;
    const before = latest(first.k);
    const diff = before ? Math.round((v[first.k]! - before[first.k]!) * 10) / 10 : 0;
    toast({
      kicker: 'Waist',
      text: `${v[first.k]} in ${first.name.toLowerCase()}`,
      sub: diff && before ? `${diff > 0 ? '+' : '−'}${Math.abs(diff)} in since ${fmtDayMonth(before.date)}` : undefined,
      action: { label: 'Undo', run: () => deleteMeasurement(m.id) },
    });
  };

  const lo = Math.min(...history.map((m) => m[kind]!)), hi = Math.max(...history.map((m) => m[kind]!));
  return (
    <Sheet title="Waist" sub="At the navel, same time of day, tape snug" page={WAIST_AIM}>
      <DateChip value={date} onChange={setDate} />
      <div className="lk-kinds" role="group" aria-label="Which measure">
        {KINDS.map((x) => <button key={x.k} type="button" className="lk-btn" aria-pressed={kind === x.k} onClick={() => setKind(x.k)}>{v[x.k] !== undefined ? '✓ ' : ''}{x.name}</button>)}
      </div>
      <p className="lk-center">
        <b className="big lit" style={{ '--c': '#7fe3f5' } as React.CSSProperties}>{(value ?? base).toFixed(1)} in</b>
        <small>{value !== undefined ? 'Ready to save' : last ? `Last time, ${fmtDayMonth(last.date)}. Move the tape to change it.` : 'Move the tape to set it.'}</small>
      </p>
      <input className="lk-tape" type="range" aria-label={`${now.name} in inches`} min={Math.round(base - 6)} max={Math.round(base + 6)} step="0.1" value={value ?? base} onChange={(e) => set(Number(e.target.value))} />
      <div className="lk-pair">
        <button type="button" className="lk-btn" onClick={() => step(-0.1)}>− 0.1</button>
        <button type="button" className="lk-btn" onClick={() => step(0.1)}>+ 0.1</button>
      </div>
      {value === undefined && last && <button type="button" className="lk-btn" onClick={() => set(base)}>Same as last time</button>}
      <small>{now.how}</small>
      {history.length > 1 && (
        <figure className="lk-hist">
          <svg viewBox="0 0 300 80" role="img" aria-label={`${now.name}, last ${history.length} readings, from ${history[0][kind]} to ${history.at(-1)![kind]} inches`}>
            <polyline fill="none" stroke="#7fe3f5" strokeWidth="3" strokeLinecap="round" points={history.map((m, i) => `${8 + (i * 284) / (history.length - 1)},${72 - ((m[kind]! - lo) / (hi - lo || 1)) * 64}`).join(' ')} />
          </svg>
          <figcaption><small>{fmtDayMonth(history[0].date)}: {history[0][kind]} in. {fmtDayMonth(history.at(-1)!.date)}: {history.at(-1)![kind]} in.</small></figcaption>
        </figure>
      )}
      <button type="button" className="lk-btn main" style={{ '--c': '#7fe3f5' } as React.CSSProperties} disabled={!Object.values(v).some((n) => n !== undefined)} onClick={save}>
        Save
      </button>
    </Sheet>
  );
}
const WAIST_AIM = { c: '#7fe3f5', d: '#94cdff', at: [0.5, 0.3] as [number, number] };

export function DrinkSheet() {
  const [date, setDate] = useLogDate();
  const toast = useToast();
  const [meal, setMeal] = useState<Meal>(mealForTime());
  const [counts, setCounts] = useState<Record<string, number>>({});
  const total = DRINKS.reduce((s, d) => s + (counts[d.id] ?? 0) * d.kcal, 0);
  const n = Object.values(counts).reduce((a, b) => a + b, 0);

  const save = async () => {
    const ids: string[] = [];
    for (const d of DRINKS) {
      const c = counts[d.id] ?? 0;
      if (!c) continue;
      const e = await addEntry({ date, meal, at: Date.now(), kind: 'drink', name: d.name, portion: `${c} × ${d.measure}`, kcal: c * d.kcal, protein: 0, drink: { type: d.id, count: c } });
      ids.push(e.id);
    }
    closeSheet();
    toast({ text: `${n} drink${n === 1 ? '' : 's'} logged · ${fmtInt(total)} kcal`, sub: 'Logged quietly.', action: { label: 'Undo', run: () => ids.forEach((id) => deleteEntry(id)) } });
  };

  return (
    <Sheet title="Drinks" sub="Cheers. Tap a bottle to pour." page={{ c: '#ff6fd8', d: '#22c4ff', at: [0.5, 0.35] }}>
      <DateChip value={date} onChange={setDate} />
      <p className="lk-neon" role="status">{n ? `${n} poured, about ${fmtInt(total)} kcal` : 'Nothing tonight'}</p>
      <DrinkShelf counts={counts} onChange={setCounts} />
      <MealPicker meal={meal} onChange={setMeal} />
      <button type="button" className="lk-btn main" style={{ '--c': '#ffd36b' } as React.CSSProperties} disabled={!n} onClick={save}>
        {n ? `Log ${n}, ${fmtInt(total)} kcal` : 'Pour a drink first'}
      </button>
    </Sheet>
  );
}

export function FreeMealSheet() {
  const settings = useSettings();
  const today = useToday();
  const [date, setDate] = useLogDate();
  useEffect(() => {
    void bump('free-open', { day: dayKey() });
  }, []);
  const toast = useToast();
  const ws = weekStart(today);
  const week = useEntriesBetween(ws, addDays(ws, 6));
  const [size, setSize] = useState('big');
  const [name, setName] = useState('');
  const [meal, setMeal] = useState<Meal>(mealForTime());
  if (!week) return <Sheet title="Free meal">{null}</Sheet>;
  const used = week.find((e) => e.kind === 'free');
  const pick = FREE_MEAL_SIZES.find((s) => s.id === size)!;
  const saved = settings && prefOn(settings.prefs, 'freeMealSaveUp') ? freeMealSaved(settings, week, today) : 0;

  const save = async () => {
    const e = await addEntry({ date, meal, at: Date.now(), kind: 'free', name: name.trim() || 'Free meal', portion: `${pick.name}, about ${fmtInt(pick.kcal)} kcal`, kcal: pick.kcal, protein: 0 });
    if (saved >= 200) void bump('saveup-used');
    closeSheet();
    toast({ kicker: 'Free meal', text: 'Enjoy it. Tomorrow is an ordinary day.', tone: 'gold', action: { label: 'Undo', run: () => deleteEntry(e.id) } });
  };

  return (
    <Sheet title="Free meal" sub="One a week. The calorie ceiling lifts for today." page={{ c: '#ffdc93', d: '#ffb066', at: [0.5, 0.35] }}>
      <DateChip value={date} onChange={setDate} />
      {used && <p><b>This week's free meal was on {weekdayName(used.date)}.</b><small>You can still log another. It just won't be free.</small></p>}
      {saved > 0 && !used && <p><b>You've saved {fmtInt(saved)} kcal this week.</b><small>Spend it here.</small></p>}
      <div className="lk-thalis" role="group" aria-label="How big">
        {FREE_MEAL_SIZES.map((f, i) => (
          <button key={f.id} type="button" aria-pressed={size === f.id} onClick={() => setSize(f.id)}>
            <svg viewBox="0 0 80 80" width={56 + i * 12} height={56 + i * 12} aria-hidden="true">
              <circle cx="40" cy="40" r="37" fill="none" stroke="#ffdc93" strokeWidth="4" />
              <circle cx="40" cy="44" r="14" fill="#ffb066" />
              {[[22, 28], [40, 20], [58, 28]].slice(0, i + 1).map(([x, y]) => <circle key={x} cx={x} cy={y} r="8" fill="#a4f3cd" />)}
            </svg>
            <span><b>{size === f.id ? '✓ ' : ''}{f.name}, about {fmtInt(f.kcal)} kcal</b><small>{f.hint}</small></span>
          </button>
        ))}
      </div>
      <label className="lk-field">
        <span>What was it? Optional</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Biryani with friends" />
      </label>
      <MealPicker meal={meal} onChange={setMeal} />
      <button type="button" className="lk-btn main" style={{ '--c': '#ffdc93' } as React.CSSProperties} onClick={save}>
        Log free meal
      </button>
    </Sheet>
  );
}
