import { useEffect, useState, type CSSProperties } from 'react';
import { addDays, dayKey, weekStart } from '../domain/dates';
import { fmt1, fmtDayMonth, fmtInt, weekdayName } from '../domain/format';
import { DRINKS, mealForTime } from '../domain/foods';
import { OUT_ORDER, OUT_SIZES, dayRange, outItem, type OutSize } from '../domain/nightOut';
import { prefOn } from '../domain/types';
import { addEntry, bump, deleteEntry, patchDay } from '../db/actions';
import { useEntriesBetween, useSettings, useToday } from '../db/hooks';
import { closeSheet, useRoute } from '../router';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toasts';
import { freeMealSaved, targetsFor } from '../state/derived';
import { stepsGoal } from '../domain/rings';
import { DateChip, useLogDate } from '../ui/DateChip';
import { DrinkShelf } from './DrinkShelf';
import { Field } from '../look/Page';
import { keep, loadKept } from './kept';
import { Tick } from './logArt';
import './logs.css';

const NEON = ['#ff4fd8', '#22c4ff', '#ffc24a'];
const HOUSES = [[0, 118, 62], [66, 96, 74], [144, 128, 58], [206, 104, 70], [280, 120, 56], [340, 100, 50]];
const WINDOWS = HOUSES.flatMap(([x, y, w]) => [[x + 10, y + 14], [x + w - 26, y + 14], [x + 10, y + 46], [x + w - 26, y + 46]]);
/** The order lights come on: a lamp or a window for each thing added. */
const ORDER = 'L0 W4 L3 W13 L1 W9 W0 L4 W18 L2 W7 W14 W21 W2 W11 W17 W6 W23'.split(' ');
const LAMPS = [32, 112, 194, 276, 356];

/** The street at night (board 5): one more light on for each thing added. */
function Street({ n }: { n: number }) {
  const lit = ORDER.slice(0, n);
  return (
    <svg className="tlg-street" viewBox="0 0 390 264" role="img" aria-label={`A street at night with ${lit.length} light${lit.length === 1 ? '' : 's'} on, one for each thing added`}>
      {[[30, 40, 16, 0], [350, 30, 22, 1], [300, 84, 10, 2], [70, 92, 9, 1], [200, 100, 7, 2], [372, 130, 13, 0], [16, 150, 10, 2]].map(([x, y, r, c], i) => (
        <circle key={i} className="tlg-float" style={{ '--d': `${i * -1.7}s` } as CSSProperties} cx={x} cy={y} r={r} fill={NEON[c]} opacity=".5" />
      ))}
      <path d="M100 0V14M290 0V14" stroke="#8d86b8" strokeWidth="2" />
      <rect x="60" y="14" width="270" height="70" rx="22" fill="#150a22" stroke="#22c4ff" strokeWidth="3.5" className="tlg-glow" style={{ '--c': '#22c4ff' } as CSSProperties} />
      <text x="195" y="63" textAnchor="middle" fontSize="42" fontWeight="800" fill="#ffe6fa" stroke="#ff4fd8" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round" className="tlg-glow tlg-flick" style={{ '--c': '#ff4fd8' } as CSSProperties}>Night out</text>
      {HOUSES.map(([x, y, w], i) => <rect key={x} x={x} y={y} width={w} height={214 - y} fill={i % 2 ? '#1b1538' : '#221a44'} />)}
      {WINDOWS.map(([x, y], i) => {
        const j = lit.indexOf(`W${i}`);
        const c = NEON[(j + 2) % 3];
        return <rect key={i} x={x} y={y} width="16" height="20" rx="3" fill={j < 0 ? '#3a3266' : c} className={j < 0 ? undefined : `tlg-glow${j === n - 1 ? ' tlg-pop' : ''}`} style={{ '--c': c } as CSSProperties} />;
      })}
      <path d="M0 214H390V264H0Z" fill="#100c22" />
      <path d="M0 214H390" stroke="#6d62a8" strokeWidth="2" />
      <path d="M10 244H380" stroke="#8d86b8" strokeWidth="3" strokeDasharray="22 20" className="tlg-road" />
      {LAMPS.map((x, i) => {
        const j = lit.indexOf(`L${i}`);
        const c = NEON[[2, 0, 1, 2, 0][i]];
        return (
          <g key={x}>
            <path d={`M${x} 214V150`} stroke="#9a93c4" strokeWidth="3.5" strokeLinecap="round" />
            {j >= 0 && <path d={`M${x} 150L${x - 30} 222H${x + 30}Z`} fill={c} opacity=".22" />}
            {j >= 0 && <ellipse cx={x} cy="226" rx="30" ry="6" fill={c} opacity=".35" />}
            <circle cx={x} cy="147" r="8" fill={j < 0 ? '#3a3266' : '#fff'} stroke={j < 0 ? '#9a93c4' : c} strokeWidth="3" className={j < 0 ? undefined : `tlg-glow${j === n - 1 ? ' tlg-pop' : ''}`} style={{ '--c': c } as CSSProperties} />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * A night out, item by item (l-away, 11 Nov): name each thing, pick light, medium or heavy, and the app keeps an
 * honest range. Drinks as before. Tomorrow eases off a little.
 */
export function NightOutSheet() {
  const settings = useSettings();
  const [today, setDate] = useLogDate();
  const toast = useToast();
  const ws = weekStart(today);
  const week = useEntriesBetween(ws, addDays(ws, 6));
  const { params } = useRoute();
  const now = useToday();
  // Left with Back, the evening stays here until the day is over.
  const [kept] = useState(() => loadKept<{ date: string; items: { name: string; size: OutSize }[]; counts: Record<string, number>; who: string }>('nightout', now, params.get('d')));
  const [items, setItems] = useState(kept?.items ?? []);
  const [draft, setDraft] = useState('');
  const [asFree, setAsFree] = useState<boolean | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>(kept?.counts ?? {});
  const [who, setWho] = useState(kept?.who ?? '');
  useEffect(() => {
    if (kept && kept.date !== today) setDate(kept.date);
  }, []);
  useEffect(() => keep('nightout', now, items.length || Object.values(counts).some(Boolean) ? { date: today, items, counts, who } : undefined), [now, today, items, counts, who]);
  if (!settings || !week) return <Sheet title="Night out">{null}</Sheet>;

  const freeUsed = week.find((e) => e.kind === 'free');
  const saveUp = prefOn(settings.prefs, 'freeMealSaveUp') ? freeMealSaved(settings, week, today) : 0;
  const drinks = DRINKS.reduce((n, d) => n + (counts[d.id] ?? 0), 0);
  const drinkKcal = DRINKS.reduce((n, d) => n + (counts[d.id] ?? 0) * d.kcal, 0);
  const std = DRINKS.reduce((n, d) => n + (counts[d.id] ?? 0) * d.std, 0);
  const range = dayRange(items.map((x) => outItem(x.name, x.size)));
  const useFree = asFree ?? !freeUsed;
  const addItem = (size: OutSize) => {
    setItems((xs) => [...xs, { name: draft.trim() || `Plate ${xs.length + 1}`, size }]);
    setDraft('');
  };
  const tomorrow = addDays(today, 1);
  const t = targetsFor(settings, tomorrow);

  const log = async () => {
    const at = Date.now();
    const ids: string[] = [];
    const m = mealForTime();
    for (const x of items) {
      const o = outItem(x.name, x.size);
      const e = await addEntry({ date: today, meal: m, at, kind: useFree ? 'free' : 'quick', ...o, name: who.trim() ? `${o.name} (${who.trim()})` : o.name });
      ids.push(e.id);
    }
    if (items.length && useFree && saveUp >= 200) void bump('saveup-used');
    for (const d of DRINKS) {
      const c = counts[d.id] ?? 0;
      if (!c) continue;
      const e = await addEntry({ date: today, meal: m, at, kind: 'drink', name: d.name, portion: `${c} × ${d.measure}`, kcal: c * d.kcal, protein: 0, drink: { type: d.id, count: c } });
      ids.push(e.id);
    }
    await patchDay(today, { nightOut: true });
    await patchDay(tomorrow, { eased: true });
    keep('nightout', now);
    closeSheet();
    toast({
      kicker: 'Night out',
      text: 'Have a good one.',
      sub: `Logged quietly. Tomorrow's step goal is ${fmtInt(stepsGoal(t, true))}.`,
      tone: 'gold',
      action: {
        label: 'Undo',
        run: async () => {
          for (const id of ids) await deleteEntry(id);
          await patchDay(today, { nightOut: false });
          await patchDay(tomorrow, { eased: false });
        },
      },
    });
  };

  const any = items.length > 0 || drinks > 0;
  const kcalLo = range.kcal[0] + drinkKcal, kcalHi = range.kcal[1] + drinkKcal;
  return (
    <Sheet title="Night out" sub={<>{today === dayKey() ? 'Tonight' : fmtDayMonth(today)}<br />Have a good one.</>} page={{ c: '#ff4fd8', d: '#22c4ff', at: [0.5, 0.25] }} className="tlg tlg-outpg">
      <Street n={items.length + drinks} />
      <DateChip value={today} onChange={setDate} />
      {kept && (items.length > 0 || drinks > 0) && (
        <div className="tlg-pad tlg-kept">
          <p role="status">Still here from before. Not logged yet.</p>
          <button type="button" className="lk-btn" onClick={() => { setItems([]); setCounts({}); setWho(''); }}>Start again</button>
        </div>
      )}
      <div className="tlg-pad">
        <label className="tlg-label">
          With who, or where? Optional
          <input className="tlg-in" value={who} onChange={(e) => setWho(e.target.value)} placeholder="With friends" autoComplete="off" />
        </label>
      </div>

      <Field name="What you ate" hue="#ff8ae4" end={<small>One at a time</small>}>
        <label className="tlg-label">
          Name it, if you like
          <input className="tlg-in" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Butter chicken" autoComplete="off" />
        </label>
        <div className="tlg-sizes">
          {OUT_ORDER.map((z, i) => (
            <button key={z} type="button" onClick={() => addItem(z)} aria-label={`Add as ${OUT_SIZES[z].name.toLowerCase()}: ${OUT_SIZES[z].hint}`}>
              <svg viewBox="0 0 60 44" aria-hidden="true">
                <ellipse cx="30" cy="32" rx="26" ry="9" fill="none" stroke="#ffd4f4" strokeWidth="2.5" />
                <path d={`M${30 - 9 - i * 6} 32a${9 + i * 6} ${8 + i * 8} 0 0 1 ${18 + i * 12} 0Z`} fill="#ff8ae4" />
              </svg>
              <b>{OUT_SIZES[z].name}</b>
              <small>{OUT_SIZES[z].kcal[0]}–{fmtInt(OUT_SIZES[z].kcal[1])}<br />kcal</small>
            </button>
          ))}
        </div>
        <small className="lk-gap">Light is a starter or a side, medium a normal main, heavy rich, fried or big. Each one keeps a range, not a made-up exact number.</small>
        {items.map((x, k) => (
          <div key={k} className="tlg-item">
            <span>{x.name}<small>{OUT_SIZES[x.size].name} · {OUT_SIZES[x.size].kcal[0]}–{fmtInt(OUT_SIZES[x.size].kcal[1])} kcal</small></span>
            <button type="button" className="lk-btn tlg-mini" aria-label={`Remove ${x.name}`} onClick={() => setItems((xs) => xs.filter((_, i) => i !== k))}>−</button>
          </div>
        ))}
        <button type="button" className="tlg-switch" aria-pressed={useFree} onClick={() => setAsFree(!useFree)}>
          <span>
            Count it as this week’s free meal
            <small>{freeUsed ? `This week's went on ${weekdayName(freeUsed.date)}.` : useFree ? 'Your calorie ring counts the day as closed.' : 'Off. It counts as usual.'}{saveUp > 0 ? ` You've saved ${fmtInt(saveUp)} kcal for it.` : ''}</small>
          </span>
          <i aria-hidden="true">{useFree && <Tick />}</i>
        </button>
      </Field>

      <Field name="Drinks" hue="#ffcf6b" className="tlg-outbar" end={<small>{drinks || 'None yet'}</small>}>
        <DrinkShelf counts={counts} onChange={setCounts} />
      </Field>

      <Field name="Tonight, roughly" hue="#6fd8ff">
        <div className="tlg-range" aria-live="polite">
          <b className="big lit" style={{ '--c': '#8fe1ff' } as CSSProperties}>{fmtInt(kcalLo)}{kcalHi !== kcalLo ? `–${fmtInt(kcalHi)}` : ''}</b> kcal
        </div>
        {items.length > 0 && <p>Protein {range.protein[0]}–{range.protein[1]} g. Football plays Fuel on slightly wider dice for it, and the match report says so.</p>}
        <p className="lk-gap">
          {drinks ? `${drinks} drink${drinks === 1 ? '' : 's'}, about ${fmt1(std)} standard drink${std === 1 ? '' : 's'}.` : 'No drinks: Designated driver.'} Logged quietly.
        </p>
        <div className="tlg-change lk-gap">
          <span>Tomorrow, Health eases off<small>Your step goal drops</small></span>
          <b style={{ color: 'var(--steps)' }}>{fmtInt(stepsGoal(t, true))}</b>
        </div>
        <button type="button" className="lk-btn main tlg-save" style={{ '--c': '#ff9fe8' } as CSSProperties} disabled={!any} onClick={log}>
          {any ? 'Save night out' : 'Add food or a drink first'}
        </button>
      </Field>
    </Sheet>
  );
}
