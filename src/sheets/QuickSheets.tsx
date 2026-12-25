import '../look/forms.css';
import { useEffect, useRef, useState } from 'react';
import { addDays, atOn, dayKey, weekStart } from '../domain/dates';
import { fmtDayMonth, fmtInt, fmtTime, weekdayName } from '../domain/format';
import { DRINKS, FREE_MEAL_SIZES, mealForTime } from '../domain/foods';
import type { ChecklistItem, Meal } from '../domain/types';
import { addEntry, bump, deleteEntry, deleteMeasurement, patchDay, patchSettings, saveMeasurement, setMissed, setSteps, setTick } from '../db/actions';
import { uid } from '../db/db';
import { isLateTick, slotStatus, slotTime } from '../domain/checklist';
import { Check } from '../ui/Check';
import { stepsGoal } from '../domain/rings';
import { useAllDays, useEntries, useEntriesBetween, useMeasurements, useSettings, useToday } from '../db/hooks';
import { closeSheet, go, useRoute } from '../router';
import { TimeTile } from '../ui/controls';
import { DrinkShelf } from './DrinkShelf';
import { keep, loadKept } from './kept';
import { Dial } from '../look/Dial';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toasts';
import { dayRings, freeMealSaved } from '../state/derived';
import { isEased, placeFor } from '../domain/places';
import { prefOn } from '../domain/types';
import { Field } from '../look/Page';
import { Pick, PickMeal } from './logArt';
import './logs.css';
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
                <button type="button" className="t16 tap44" style={{ textAlign: 'left', minHeight: 44 }} onClick={() => setEditing(item.id)} aria-label={`Rename ${item.name}`}>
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
const tenth = (n: number) => Math.round(n * 10) / 10;
/** Points of the tape's drawing to one inch. */
const PX = 64;

/** The tape itself: drag it and the reading moves under the mark. */
function Tape({ value, lo, hi, onChange }: { value: number; lo: number; hi: number; onChange: (v: number) => void }) {
  const drag = useRef<{ x: number; v: number } | null>(null);
  return (
    <div
      className="tlg-tapewrap"
      aria-hidden="true"
      onPointerDown={(e) => { drag.current = { x: e.clientX, v: value }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const scale = Math.max(e.currentTarget.clientWidth / 354, 92 / 84) || 1;
        onChange(Math.min(hi, Math.max(lo, tenth(drag.current.v - (e.clientX - drag.current.x) / (PX * scale)))));
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <svg className="tlg-tapesvg" viewBox="-177 0 354 84" preserveAspectRatio="xMidYMid slice">
        <g transform={`translate(${-(value - lo) * PX} 0)`}>
          <rect x="-200" y="0" width={(hi - lo) * PX + 400} height="76" fill="#d8f8fc" />
          {Array.from({ length: (hi - lo) * 10 + 1 }, (_, i) => {
            const x = (i * PX) / 10, big = i % 10 === 0;
            return (
              <g key={i}>
                <path d={`M${x} 0v${big ? 34 : i % 5 === 0 ? 24 : 14}`} stroke="#0d3a43" strokeWidth={big ? 3 : 1.6} />
                {big && <text x={x} y="62" textAnchor="middle" fontSize="24" fontWeight="800" fill="#0d3a43">{lo + i / 10}</text>}
              </g>
            );
          })}
        </g>
        <path d="M0 -4V80" stroke="#0a6c82" strokeWidth="5" />
        <path d="M-10 0H10L0 14Z" fill="#0a6c82" />
      </svg>
    </div>
  );
}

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
  const shown = value ?? base;
  const set = (n: number | undefined) => setV((x) => ({ ...x, [kind]: n }));
  const step = (by: number) => set(tenth(shown + by));
  const history = sorted.filter((m) => m[kind] !== undefined).slice(-12);

  const save = async () => {
    const m = await saveMeasurement({ date, ...v });
    closeSheet();
    const first = KINDS.find((x) => v[x.k] !== undefined)!;
    const before = latest(first.k);
    const diff = before ? tenth(v[first.k]! - before[first.k]!) : 0;
    toast({
      kicker: 'Waist',
      text: `${v[first.k]} in ${first.name.toLowerCase()}`,
      sub: diff && before ? `${diff > 0 ? '+' : '−'}${Math.abs(diff)} in since ${fmtDayMonth(before.date)}` : undefined,
      action: { label: 'Undo', run: () => deleteMeasurement(m.id) },
    });
  };

  const lo = Math.floor(base - 8), hi = Math.ceil(base + 8);
  // The loop is drawn smaller as the reading falls. Shoulders are read on the same drawing, shifted down.
  const loop = (n: number) => Math.max(40, Math.min(160, 60 + ((kind === 'shoulders' ? n - 12 : n) - 30) * 13));
  const diff = value !== undefined && last ? tenth(value - last[kind]!) : 0;
  const said = !last
    ? value === undefined ? 'No earlier reading for this one. Move the tape to set it.' : 'Ready to save.'
    : value === undefined ? `Last ${last[kind]} in, on ${fmtDayMonth(last.date)}. Pull the tape to today’s.`
    : diff ? `${Math.abs(diff)} in ${diff < 0 ? 'smaller' : 'bigger'} than ${fmtDayMonth(last.date)}` : `The same as ${fmtDayMonth(last.date)}`;
  const min = Math.min(...history.map((m) => m[kind]!)), max = Math.max(...history.map((m) => m[kind]!));
  const at = (i: number, x: number) => [14 + (i * 326) / Math.max(1, history.length - 1), 16 + ((max - x) / (max - min || 1)) * 72] as const;
  return (
    <Sheet title="Waist" sub="At the navel, tape snug, not tight" page={WAIST_AIM} className="tlg">
      <DateChip value={date} onChange={setDate} />
      <div className="tlg-pad">
        <Pick label="Which measure" colour="var(--weight)" columns={2} value={kind} onChange={setKind} options={KINDS.map((x) => ({ id: x.k, label: v[x.k] !== undefined ? `${x.name} · ${v[x.k]}` : x.name }))} />
      </div>
      <div className="tlg-pad tlg-center">
        <svg className="tlg-ch" viewBox="0 0 354 150" aria-hidden="true">
          {last && <ellipse cx="177" cy="70" rx={loop(base)} ry={loop(base) * 0.36} fill="none" stroke="#b7d5da" strokeWidth="2" strokeDasharray="6 6" />}
          <ellipse className="tlg-loop tlg-glow" style={{ '--c': '#7fe3f5' } as React.CSSProperties} cx="177" cy="70" rx={loop(shown)} ry={loop(shown) * 0.36} fill="none" stroke="#bff4fb" strokeWidth="10" />
        </svg>
        <div className="tlg-wv"><b className="big lit" style={{ '--c': '#7fe3f5' } as React.CSSProperties}>{shown.toFixed(1)}</b> in</div>
        <p aria-live="polite">{said}</p>
      </div>
      <Tape value={shown} lo={lo} hi={hi} onChange={set} />
      <div className="tlg-pad tlg-stack">
        <small>Drag the tape, or use the slider.</small>
        <input className="tlg-slider" type="range" aria-label={`${now.name} in inches`} min={lo} max={hi} step="0.1" value={shown} onChange={(e) => set(Number(e.target.value))} />
        <div className="tlg-two">
          <button type="button" className="lk-btn" onClick={() => step(-0.1)}>0.1 less</button>
          <button type="button" className="lk-btn" onClick={() => step(0.1)}>0.1 more</button>
        </div>
        {value === undefined && last && <button type="button" className="lk-btn" onClick={() => set(base)}>Same as last time</button>}
        <p>{now.how}</p>
        <button type="button" className="lk-btn main" style={{ '--c': '#7fe3f5' } as React.CSSProperties} disabled={!Object.values(v).some((n) => n !== undefined)} onClick={save}>
          Save waist
        </button>
      </div>
      {history.length > 1 && (
        <Field name={`${now.name} so far`} hue="#7fe3f5" end={<small>inches</small>}>
          <svg className="tlg-ch tlg-hist" viewBox="0 0 354 120" role="img" aria-label={`${now.name}, last ${history.length} readings, from ${history[0][kind]} on ${fmtDayMonth(history[0].date)} to ${history.at(-1)![kind]} inches on ${fmtDayMonth(history.at(-1)!.date)}`}>
            <polyline className="tlg-glow" style={{ '--c': '#7fe3f5' } as React.CSSProperties} points={history.map((m, i) => at(i, m[kind]!).join(',')).join(' ')} fill="none" stroke="#7fe3f5" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            {history.map((m, i) => <circle key={m.id} cx={at(i, m[kind]!)[0]} cy={at(i, m[kind]!)[1]} r="5" fill="#fff" />)}
            <text x="4" y="117" fontSize="18" fill="#d5e0e8">{history[0][kind]} on {fmtDayMonth(history[0].date)}</text>
            <text x="350" y="117" textAnchor="end" fontSize="18" fill="#fff" fontWeight="800">{history.at(-1)![kind]} on {fmtDayMonth(history.at(-1)!.date)}</text>
          </svg>
        </Field>
      )}
    </Sheet>
  );
}
const WAIST_AIM = { c: '#7fe3f5', d: '#4f9dff', at: [0.5, 0.3] as [number, number] };

export function DrinkSheet() {
  const [date, setDate] = useLogDate();
  const today = useToday();
  const days = useAllDays();
  const entries = useEntries(date);
  const toast = useToast();
  const [meal, setMeal] = useState<Meal>(mealForTime());
  const { params } = useRoute();
  // Poured but never logged: Back leaves them on the bar until the day is over.
  const [kept] = useState(() => loadKept<{ date: string; counts: Record<string, number> }>('drinks', today, params.get('d')));
  const [counts, setCounts] = useState<Record<string, number>>(kept?.counts ?? {});
  const total = DRINKS.reduce((s, d) => s + (counts[d.id] ?? 0) * d.kcal, 0);
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  const logged = (entries ?? []).filter((e) => e.kind === 'drink').reduce((t, e) => t + (e.drink?.count ?? 1), 0);
  const dry = !!days?.find((d) => d.date === date)?.noDrinks;

  useEffect(() => {
    if (kept && kept.date !== date) setDate(kept.date);
  }, []);
  useEffect(() => keep('drinks', today, n ? { date, counts } : undefined), [today, date, counts]);

  const save = async () => {
    const ids: string[] = [];
    for (const d of DRINKS) {
      const c = counts[d.id] ?? 0;
      if (!c) continue;
      const e = await addEntry({ date, meal, at: Date.now(), kind: 'drink', name: d.name, portion: `${c} × ${d.measure}`, kcal: c * d.kcal, protein: 0, drink: { type: d.id, count: c } });
      ids.push(e.id);
    }
    if (dry) await patchDay(date, { noDrinks: false });
    keep('drinks', today);
    closeSheet();
    toast({ text: `${n} drink${n === 1 ? '' : 's'} logged · ${fmtInt(total)} kcal`, sub: 'Logged quietly.', action: { label: 'Undo', run: () => ids.forEach((id) => deleteEntry(id)) } });
  };

  return (
    <Sheet title="Drinks" sub={date === today ? 'Tonight' : fmtDayMonth(date)} page={{ c: '#e89a3c', d: '#a02a52', at: [0.5, 0.35] }} className="tlg tlg-barpg">
      <p className="tlg-sign tlg-flick" role="status">{['What are you having?', 'One down', 'Two on the bar'][n] ?? 'A proper evening'}</p>
      <DateChip value={date} onChange={setDate} />
      {kept && n > 0 && (
        <div className="tlg-pad tlg-kept">
          <p role="status">Still on the bar from before. Not logged yet.</p>
          <button type="button" className="lk-btn" onClick={() => setCounts({})}>Clear the bar</button>
        </div>
      )}
      <DrinkShelf counts={counts} onChange={setCounts} />
      <div className="tlg-pad tlg-stack">
        {logged > 0 && <p className="tlg-kline">{logged} already logged {date === today ? 'today' : 'that day'}.</p>}
        <PickMeal meal={meal} onChange={setMeal} label="Meal it goes with" />
        {!n && !logged && (
          <button type="button" className="lk-btn tlg-dry" aria-pressed={dry} onClick={() => void patchDay(date, { noDrinks: !dry })}>
            {dry ? '✓ Nothing tonight. Enjoy the evening.' : 'Nothing tonight'}
          </button>
        )}
      </div>
      <div className="lk-foot">
        <button type="button" className="lk-btn main" style={{ '--c': '#ffd36b' } as React.CSSProperties} disabled={!n} onClick={save}>
          {n ? `Log ${n}, ${fmtInt(total)} kcal` : 'Pour a drink first'}
        </button>
      </div>
    </Sheet>
  );
}

/** How many of the thali's seven bowls each size fills. */
const BOWLS: Record<string, number> = { small: 2, big: 4, feast: 7 };
const BOWL_C = ['#ffc178', '#f7dc7c', '#ff9f4d', '#ffe3b8'];

/** The thali: it fills by size, and a feast gets rays. */
function Thali({ size, name }: { size: string; name: string }) {
  const full = BOWLS[size] ?? 0;
  return (
    <svg className="tlg-thali" viewBox="0 0 300 260" role="img" aria-label={`A thali with ${full} bowls filled, for a ${name.toLowerCase()} meal`}>
      {size === 'feast' && Array.from({ length: 24 }, (_, i) => {
        const a = (i * Math.PI) / 12;
        return <path key={i} className="tlg-blink" d={`M${150 + 128 * Math.cos(a)} ${130 + 122 * Math.sin(a)}L${150 + 142 * Math.cos(a)} ${130 + 134 * Math.sin(a)}`} stroke="#ffd98a" strokeWidth="3" strokeLinecap="round" />;
      })}
      <circle cx="150" cy="130" r="122" fill="#232d36" stroke="#e8f2f8" strokeWidth="4" />
      <circle cx="150" cy="130" r="112" fill="none" stroke="#8fa3b3" strokeWidth="1.5" />
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * 2 * Math.PI - Math.PI / 2;
        const x = +(150 + 80 * Math.cos(a)).toFixed(1), y = +(130 + 80 * Math.sin(a)).toFixed(1);
        return (
          <g key={i}>
            <circle cx={x} cy={y} r="26" fill="#141c24" stroke="#c4d3df" strokeWidth="2.5" />
            {i < full && <circle className="tlg-land tlg-glow" style={{ '--c': BOWL_C[i % 4] } as React.CSSProperties} cx={x} cy={y} r="20" fill={BOWL_C[i % 4]} />}
            {i < full && <circle cx={x - 7} cy={y - 7} r="5" fill="#fff" opacity=".5" />}
          </g>
        );
      })}
      <path d="M118 136q8-30 34-28t30 26q-6 22-32 22t-32-20Z" fill="#fff1dd" />
    </svg>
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
    <Sheet title="Free meal" sub="One a week. The calorie ceiling lifts for today." page={{ c: '#ffc24a', d: '#ff9a5c', at: [0.5, 0.35] }} className="tlg">
      <DateChip value={date} onChange={setDate} />
      <div className="tlg-pad tlg-stack">
        {used && <p><b>This week's free meal was on {weekdayName(used.date)}.</b><small>You can still log another. It just won't be free.</small></p>}
        {saved > 0 && !used && <p><b>You've saved {fmtInt(saved)} kcal this week.</b><small>Spend it here.</small></p>}
        <Thali size={size} name={pick.name} />
        <div className="tlg-center tlg-kcal"><b className="big lit" style={{ '--c': '#ffb066' } as React.CSSProperties}>{fmtInt(pick.kcal)}</b> kcal<small>{pick.hint}</small></div>
        <Pick label="How big" value={size} onChange={setSize} options={FREE_MEAL_SIZES.map((f) => ({ id: f.id, label: <>{f.name}<br />{fmtInt(f.kcal)}</> }))} />
        <label className="tlg-label">
          What was it? Optional
          <input className="tlg-in" value={name} onChange={(e) => setName(e.target.value)} placeholder="Biryani with friends" autoComplete="off" />
        </label>
        <PickMeal meal={meal} onChange={setMeal} />
        <button type="button" className="lk-btn main" style={{ '--c': '#ffb066' } as React.CSSProperties} onClick={save}>
          {used ? 'Log the meal' : 'Log free meal'}
        </button>
      </div>
    </Sheet>
  );
}
