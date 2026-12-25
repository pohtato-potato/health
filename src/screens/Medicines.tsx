import { useToast } from '../ui/Toasts';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { headlineFor, newMedicine } from '../domain/trackRules';
import { dayOfLogging, addDays, dayKey, dayRange, daysBetween } from '../domain/dates';
import { fmtDayMonth, fmtDayShort, fmtTime } from '../domain/format';
import { courseOn, dayDoses, dayTone, DEFAULT_MED_REWARDS, keptCount, refillBy } from '../domain/medicines';
import { slotTime, tickFor } from '../domain/checklist';
import type { Appointment, ChecklistItem, MedRewards } from '../domain/types';
import { patchSettings, setTick } from '../db/actions';
import { useAllDays, useSettings, useToday } from '../db/hooks';
import { openSheet } from '../router';
import { Field, HUE } from '../look/Page';
import { Loading, YouPage } from './you/kit';
import { IntField, SwitchRow, TimeTile } from '../ui/controls';
import { Bottle, DayArc } from './meds/DayArc';
import { DoseGrid } from './meds/MedParts';

const REWARD_ROWS: { id: keyof MedRewards; title: string; sub: string }[] = [
  { id: 'keptWeek', title: 'A kept week', sub: 'A moment when every dose of the week was on time' },
  { id: 'perfectDay', title: 'Part of a perfect day', sub: 'Every dose on time also counts toward the night sky' },
  { id: 'keptCount', title: 'A kept count', sub: 'Per medicine; a miss pauses it, never resets it' },
];

const minutesLabel = (m: number) => fmtTime(new Date(2000, 0, 1, Math.floor(m / 60), m % 60).getTime());

/** You › Medicines: each medicine with its course, stock and kept count, appointments, rewards, and the last week. */
export function MedicinesPage() {
  const settings = useSettings();
  const days = useAllDays();
  const today = useToday();
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftSlot, setDraftSlot] = useState('8 am');
  if (!settings || !days) return <Loading />;
  const head = headlineFor('meds', { today, settings, days, entries: [], sessions: [], sets: [], measurements: [] });
  const meds = settings.checklist.filter((i) => i.active && i.med);
  const rewards = settings.medRewards ?? DEFAULT_MED_REWARDS;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 7));
  const byDate = new Map(days.map((d) => [d.date, d]));
  const dayOf = (date: string) => byDate.get(date) ?? { date };
  const month = dayRange(`${today.slice(0, 7)}-01`, today).map((date) => dayDoses(meds, dayOf(date), settings))
    .reduce((a, x) => ({ planned: a.planned + x.planned, onTime: a.onTime + x.onTime, late: a.late + x.late, missed: a.missed + x.missed }), { planned: 0, onTime: 0, late: 0, missed: 0 });
  const appts = (settings.appointments ?? []).filter((a) => a.date >= today).sort((a, b) => a.date.localeCompare(b.date));

  // One row for every dose due today: its key is the checklist's own.
  const todayDay = byDate.get(today);
  const doses = meds.flatMap((m) => courseOn(today, m).map((slot, n) => ({ m, slot, key: `${m.id}:${n}`, at: slotTime(slot, settings, todayDay), taken: todayDay?.ticks?.[`${m.id}:${n}`] })));
  const left = doses.filter((d) => d.taken === undefined).length;
  const tick = (key: string, slot: string, on: boolean) => {
    const { at, recordedLate } = tickFor(today, slot, settings, todayDay, on, Date.now());
    void setTick(today, key, on, at, recordedLate);
  };
  const byTime = [...meds].sort((a, b) => firstTime(a) - firstTime(b));
  function firstTime(m: ChecklistItem) {
    const own = doses.filter((d) => d.m.id === m.id).map((d) => d.at);
    return own.length ? Math.min(...own) : Number.MAX_SAFE_INTEGER;
  }

  return (
    <YouPage title="Medicines" sub="and supplements">
      <div className="lk-pad">
        <h1>{meds.length === 0 ? 'No medicines yet' : doses.length === 0 ? 'Nothing due today' : left === 0 ? 'All taken for today' : `${left} left for today`}</h1>
        {head.next && <p className="yo-p">{head.next}</p>}
        {doses.length > 0 && <DayArc doses={doses.map((d) => ({ key: d.key, name: d.m.name, at: d.at, taken: d.taken !== undefined }))} />}
      </div>

      <div className="lk-pad">
        {byTime.map((m) => (
          <MedCard key={m.id} item={m} today={today} days={days} settings={settings} showKept={rewards.keptCount}>
            {doses.filter((d) => d.m.id === m.id).map((d, _, own) => {
              const which = own.length > 1 ? `${minutesLabel(d.at)} ` : '';
              return d.taken === undefined
                ? <button key={d.key} type="button" className="lk-btn yo-take" aria-label={`Mark ${which}${m.name} taken`} onClick={() => tick(d.key, d.slot, true)}>Mark {which}taken</button>
                : <button key={d.key} type="button" className="lk-btn yo-taken" aria-label={`${which}${m.name} taken at ${fmtTime(d.taken)}. Undo`} onClick={() => tick(d.key, d.slot, false)}>{which}Taken ✓<small>Tap to undo</small></button>;
            })}
          </MedCard>
        ))}
        <button type="button" className="lk-btn wide" onClick={() => setAdding(true)}>+ Add a medicine or supplement</button>
        {adding && (
          <div className="yo-form">
            <label>Name<input autoFocus value={draftName} onChange={(e) => setDraftName(e.target.value)} /></label>
            <label>When<input value={draftSlot} onChange={(e) => setDraftSlot(e.target.value)} /></label>
            <div className="lk-acts">
              <button type="button" className="lk-btn" onClick={() => { setAdding(false); setDraftName(''); }}>Cancel</button>
              <button type="button" className="lk-btn main" disabled={!draftName.trim()} onClick={async () => {
                const item = newMedicine(draftName, draftSlot, Date.now());
                if (item) await patchSettings((st) => ({ checklist: [...st.checklist, item] }));
                setAdding(false);
                setDraftName('');
              }}>Save</button>
            </div>
          </div>
        )}
        {meds.length === 0 && !adding && (
          <>
            <p className="yo-p">Add one here, or mark an item on your checklist as a medicine, to follow its course, stock and doses on time.</p>
            <button type="button" className="lk-btn wide" onClick={() => openSheet('checklist')}>Open the checklist</button>
          </>
        )}
      </div>

      <Field name="Appointments" hue="#c9b3ff">
        <Appointments appts={appts} today={today} />
      </Field>

      {meds.length > 0 && (
        <Field name="Last 7 days" hue="#8fe6f2">
          <p className="yo-p">
            {month.planned
              ? `${month.onTime} of ${month.planned} doses on time this month. ${month.late + month.missed ? `${month.late} late and ${month.missed} missed.` : 'None late or missed.'}`
              : 'Nothing due this month.'}
          </p>
          <DoseGrid days={week} rows={meds.map((m) => ({ name: m.name, tones: week.map((date) => dayTone(dayDoses([m], dayOf(date), settings))) }))} />
        </Field>
      )}

      <OtherItems items={settings.checklist.filter((i) => i.active && !i.med)} />

      <Field name="What an on-time dose gives you" hue={HUE.meal}>
        <div className="yo-rows">
          {REWARD_ROWS.map((r) => (
            <SwitchRow key={r.id} title={r.title} sub={r.sub} checked={rewards[r.id]} onChange={(v) => void patchSettings({ medRewards: { ...rewards, [r.id]: v } })} />
          ))}
        </div>
        <p className="yo-p yo-soft">Reminders stay in the app: the next dose shows on Today two hours ahead. No phone notifications.</p>
      </Field>
    </YouPage>
  );
}

/** One medicine: a drawn bottle whose level is the stock, what and when, its dose buttons, restock and edit. */
function MedCard({ item, today, days, settings, showKept, children }: { item: ChecklistItem; today: string; days: NonNullable<ReturnType<typeof useAllDays>>; settings: NonNullable<ReturnType<typeof useSettings>>; showKept: boolean; children?: ReactNode }) {
  const med = item.med!;
  const slots = courseOn(today, item);
  const next = (med.courses ?? []).filter((c) => c.from > today).sort((a, b) => a.from.localeCompare(b.from))[0];
  const kept = keptCount(item, days, settings, today);
  const refill = med.stock ? refillBy(med.stock, item, today) : undefined;
  const covers = refill ? daysBetween(today, refill) : undefined;
  const save = (patch: Partial<typeof med>) => patchSettings((s) => ({ checklist: s.checklist.map((i) => (i.id === item.id ? { ...i, med: { ...med, ...patch } } : i)) }));
  const times = (list: string[]) => list.map((x) => minutesLabel(slotTime(x, settings, undefined))).join(', ');

  const [edit, setEdit] = useState(false);
  if (edit) return <MedEditor item={item} settings={settings} today={today} onDone={() => setEdit(false)} />;
  return (
    <div className="yo-med">
      {/* The level is how many days the stock covers; a month or more fills it. */}
      <Bottle level={med.stock ? Math.min(1, (covers ?? 30) / 30) : undefined} />
      <div className="yo-med-say">
        <h3>{item.name}</h3>
        <small>{[med.kind === 'supplement' ? 'Supplement' : 'Medicine', med.form, med.dose].filter(Boolean).join(', ')}</small>
        <small>{slots.length ? times(slots) : 'Course ended'}{med.stock ? `, ${med.stock.perDose} at a time` : ''}</small>
        {med.stock
          ? <b className={covers !== undefined && covers <= 7 ? 'low' : undefined}>{med.stock.left} left{covers === undefined ? '' : `, ${covers} ${covers === 1 ? 'day' : 'days'}`}</b>
          : <b className="none">Stock not logged</b>}
        {refill && <small>{covers !== undefined && covers <= 7 ? 'Running low. ' : ''}Refill by {refill === today ? 'today' : fmtDayMonth(refill)}</small>}
        {next && <small>From {fmtDayShort(next.from)}: {next.slots.length ? times(next.slots) : 'stops'}</small>}
        {showKept && kept.count > 0 && <small title={kept.paused ? 'Paused by a miss; the next on-time dose starts it again' : undefined}>{kept.count} kept{kept.paused ? ', paused' : ''}</small>}
      </div>
      <div className="yo-med-act">
        {children}
        <div className="lk-acts">
          <StockEditor left={med.stock?.left} onSave={(left) => void save({ stock: left === undefined ? undefined : { left, perDose: med.stock?.perDose ?? 1 } })} />
          <button type="button" className="lk-btn" aria-label={`Edit ${item.name}`} onClick={() => setEdit(true)}>Edit</button>
        </div>
      </div>
    </div>
  );
}

const FORMS = ['drops', 'tablet', 'capsule', 'powder', 'liquid', 'other'] as const;

/** "8 am", "8:30 pm": the slot text the checklist reads. */
function slotText(m: number): string {
  const h = Math.floor(m / 60) % 24;
  const min = m % 60;
  return `${h % 12 || 12}${min ? `:${String(min).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

/** Every detail of one medicine or supplement: kind, form, dose, times, a course change from a date, and stock. */
function MedEditor({ item, settings, today, onDone }: { item: ChecklistItem; settings: NonNullable<ReturnType<typeof useSettings>>; today: string; onDone: () => void }) {
  const [name, setName] = useState(item.name);
  const [kind, setKind] = useState<'medicine' | 'supplement'>(item.med?.kind ?? 'medicine');
  const [form, setForm] = useState(item.med?.form);
  const [dose, setDose] = useState(item.med?.dose ?? '');
  const [slots, setSlots] = useState<string[]>(item.slots.length ? item.slots : ['8 am']);
  const course = item.med?.courses?.[0];
  const [changes, setChanges] = useState(!!course);
  const [from, setFrom] = useState(course?.from ?? addDays(today, 7));
  const [later, setLater] = useState<string[]>(course?.slots ?? ['8 am']);
  const [left, setLeft] = useState(item.med?.stock?.left);
  const [perDose, setPerDose] = useState(item.med?.stock?.perDose ?? 1);
  const toMin = (x: string) => slotTime(x, settings, undefined);

  const times = (list: string[], set: (l: string[]) => void, label: string) => (
    <div className="col gap6">
      {list.map((x, i) => (
        <div key={i} className="row" style={{ gap: 8 }}>
          <TimeTile label={`${label} ${i + 1}`} minutes={toMin(x)} onChange={(m) => set(list.map((y, j) => (j === i ? slotText(m) : y)))} />
          {list.length > 1 && (
            <button type="button" className="lk-btn" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => set(list.filter((_, j) => j !== i))}>
              Remove
            </button>
          )}
        </div>
      ))}
      <button type="button" className="link t14" style={{ alignSelf: 'flex-start', minHeight: 36 }} onClick={() => set([...list, '9 pm'])}>
        + Add a time
      </button>
    </div>
  );

  const save = async () => {
    await patchSettings((s) => ({
      checklist: s.checklist.map((i) =>
        i.id !== item.id
          ? i
          : {
              ...i,
              name: name.trim() || i.name,
              slots,
              med: {
                kind,
                since: item.med?.since,
                form,
                dose: dose.trim() || undefined,
                courses: changes ? [{ from, slots: later }] : undefined,
                stock: left === undefined ? undefined : { left, perDose },
              },
            },
      ),
    }));
    onDone();
  };

  return (
    <div className="card" style={{ gap: 12 }}>
      <input className="field" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" spellCheck autoCapitalize="sentences" />
      <div className="row" style={{ gap: 8, justifyContent: 'flex-start' }} role="radiogroup" aria-label="Kind">
        {(['medicine', 'supplement'] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={`chip sm${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
            {k === 'medicine' ? 'Medicine' : 'Supplement'}
          </button>
        ))}
      </div>
      <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-start' }} role="radiogroup" aria-label="Form">
        {FORMS.map((f) => (
          <button key={f} type="button" role="radio" aria-checked={form === f} className={`chip sm${form === f ? ' on' : ''}`} onClick={() => setForm(form === f ? undefined : f)}>
            {f}
          </button>
        ))}
      </div>
      <input className="field" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="Dose, e.g. 5 g, or 1 drop in both eyes" aria-label="Dose" />
      <div className="lbl">Times</div>
      {times(slots, setSlots, 'Time')}
      <SwitchRow title="Changes on a date" sub="A course that ends or changes: 4 a day until then, 2 after" checked={changes} onChange={setChanges} />
      {changes && (
        <>
          <label className="flabel">
            <span className="lbl">From</span>
            <input className="field" type="date" value={from} min={today} onChange={(e) => setFrom(e.target.value)} />
          </label>
          {times(later, setLater, 'Then')}
          <button type="button" className="link t14" style={{ alignSelf: 'flex-start', minHeight: 36 }} onClick={() => setLater([])}>
            It stops on that date
          </button>
        </>
      )}
      <div className="lbl">Stock</div>
      <div className="grid2">
        <label className="flabel">
          <span className="t14 q">Left</span>
          <IntField value={left} onChange={setLeft} placeholder="Not tracked" label="How many are left" />
        </label>
        <label className="flabel">
          <span className="t14 q">Per dose</span>
          <IntField value={perDose} onChange={(v) => setPerDose(v ?? 1)} label="Used per dose" />
        </label>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="lk-btn grow" onClick={onDone}>
          Cancel
        </button>
        <button type="button" className="lk-btn main grow" onClick={() => void save()}>
          Save
        </button>
      </div>
    </div>
  );
}

function StockEditor({ left, onSave }: { left?: number; onSave: (left?: number) => void }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(left === undefined ? '' : String(left));
  if (!open)
    return (
      <button type="button" className="lk-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>
        {left === undefined ? 'Track how many are left' : 'Restocked'}
      </button>
    );
  return (
    <div className="row" style={{ gap: 8 }}>
      <input className="field" inputMode="numeric" aria-label="How many are left" value={v} onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, ''))} />
      <button
        type="button"
        className="lk-btn"
        onClick={() => {
          onSave(v === '' ? undefined : Number(v));
          setOpen(false);
        }}
      >
        Save
      </button>
    </div>
  );
}

/** Checklist items not yet marked as a medicine. */
function OtherItems({ items }: { items: ChecklistItem[] }) {
  if (!items.length) return null;
  const mark = (i: ChecklistItem, kind: 'medicine' | 'supplement') => patchSettings((s) => ({ checklist: s.checklist.map((x) => (x.id === i.id ? { ...x, med: { kind, since: dayOfLogging(Date.now()) } } : x)) }));
  return (
    <Field name="On the checklist" hue={HUE.list}>
      {items.map((i) => (
        <div key={i.id} className="row" style={{ gap: 8 }}>
          <span className="t15 grow">{i.name}</span>
          <button type="button" className="lk-btn" onClick={() => void mark(i, 'medicine')}>
            Medicine
          </button>
          <button type="button" className="lk-btn" onClick={() => void mark(i, 'supplement')}>
            Supplement
          </button>
        </div>
      ))}
    </Field>
  );
}

function Appointments({ appts, today }: { appts: Appointment[]; today: string }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(addDays(today, 7));
  const [note, setNote] = useState('');
  const save = (list: Appointment[]) => patchSettings({ appointments: list });
  const toast = useToast();
  /** Removing can be taken back: it goes into the list as it then stands, in its old place. */
  const remove = async (a: Appointment) => {
    const at = appts.indexOf(a);
    await save(appts.filter((x) => x.id !== a.id));
    toast({
      text: `${a.title} removed`,
      action: { label: 'Undo', run: () => void patchSettings((st) => {
        const list = (st.appointments ?? []).filter((x) => x.id !== a.id);
        list.splice(at, 0, a);
        return { appointments: list };
      }) },
    });
  };
  return (
    <>
      {appts.length === 0 && <p className="yo-p">Nothing booked.</p>}
      {appts.map((a) => {
        const away = daysBetween(today, a.date);
        return (
          <div key={a.id} className="yo-appt">
            <div className="lk-ln">
              <span>{a.title}<small>{fmtDayShort(a.date)}{a.time !== undefined ? `, ${minutesLabel(a.time)}` : ''}</small></span>
              <b className="yo-val" style={{ '--c': '#dcd2ff' } as CSSProperties}>{away === 0 ? 'today' : `in ${away} ${away === 1 ? 'day' : 'days'}`}</b>
            </div>
            {a.notes.length > 0 && (
              <ul>
                {a.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
            <div className="row" style={{ gap: 8 }}>
              <input className="field" value={note} placeholder="A note to take along" aria-label={`A note for ${a.title}`} onChange={(e) => setNote(e.target.value)} spellCheck autoCapitalize="sentences" />
              <button
                type="button"
                className="lk-btn"
                disabled={!note.trim()}
                onClick={() => {
                  void save(appts.map((x) => (x.id === a.id ? { ...x, notes: [...x.notes, note.trim()] } : x)));
                  setNote('');
                }}
              >
                Add
              </button>
            </div>
            <button type="button" className="lk-btn wide" onClick={() => void remove(a)}>
              Done, remove it
            </button>
          </div>
        );
      })}
      <div className="yo-form md-add">
        <h3>New appointment</h3>
        <input className="field" value={title} placeholder="Eye check" aria-label="Appointment" onChange={(e) => setTitle(e.target.value)} spellCheck autoCapitalize="sentences" />
        <input className="field" type="date" aria-label="Appointment date" value={date} min={dayKey()} onChange={(e) => setDate(e.target.value)} />
        <button
          type="button"
          className="lk-btn"
          disabled={!title.trim() || !date}
          onClick={() => {
            void save([...appts, { id: `ap${Date.now()}`, date, title: title.trim(), notes: [] }]);
            setTitle('');
          }}
        >
          Add
        </button>
      </div>
    </>
  );
}
