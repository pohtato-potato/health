import { fmtDuration, fmtInt } from '../../domain/format';
import { addDays, type DayKey } from '../../domain/dates';
import { bodyChange, dailyChange, meanBetween, seriesOf, SPAN, type MeasureKey, type YouInput } from '../../domain/youStats';
import { Field } from '../../look/Page';
import { INK, tint } from './kit';

interface Row { key: MeasureKey; name: string; less: string; more: string; unit: string; fmt: (n: number) => string; body?: boolean }
const ROWS: Row[] = [
  { key: 'weight', name: 'Weight', unit: 'kg', less: 'lighter', more: 'heavier', fmt: (n) => n.toFixed(1), body: true },
  { key: 'waist', name: 'Waist', unit: 'in', less: 'smaller', more: 'bigger', fmt: (n) => n.toFixed(1), body: true },
  { key: 'steps', name: 'Steps', unit: 'steps', less: 'fewer a day', more: 'more a day', fmt: (n) => fmtInt(Math.round(n)) },
  { key: 'sleep', name: 'Sleep', unit: 'min', less: 'less a night', more: 'more a night', fmt: (n) => fmtDuration(n) },
  { key: 'protein', name: 'Protein', unit: 'g', less: 'less protein', more: 'more protein', fmt: (n) => fmtInt(Math.round(n)) },
];

/** What changed, in words: "4.7 kg lighter". Level when the rounded difference is nothing. */
export function changeWords(delta: number, r: Pick<Row, 'body' | 'unit' | 'less' | 'more'>): string {
  const size = r.body ? Math.abs(delta).toFixed(1) : fmtInt(Math.round(Math.abs(delta)));
  return Number(size.replace(/,/g, '')) === 0 ? 'Level' : `${size} ${r.unit} ${delta < 0 ? r.less : r.more}`;
}

/** Day one against a later day (today by default): the same five rows everywhere. */
export function ThenAndNow({ you, at, name = 'Then and now' }: { you: YouInput & { start: string }; at?: DayKey; name?: string }) {
  const day = at ?? you.today;
  const upTo = (m: Map<DayKey, number>) => new Map([...m].filter(([d]) => d <= day));
  return (
    <Field name={name} hue="#8fe6f2">
      {ROWS.map((r) => {
        const all = seriesOf(r.key, you);
        // A later day in the past compares the 30 days ending on it; today uses the last 30 full days.
        const c = r.body ? bodyChange(upTo(all)) : dailyChange(all, you.start, at ? addDays(at, 1) : you.today);
        const only = r.body ? undefined : meanBetween(all, addDays(day, -SPAN), at ? day : addDays(day, -1));
        return (
          <div key={r.key} className="yo-cmp" style={tint(INK[r.key])}>
            {r.name}
            {c ? (
              <>
                <b>{changeWords(r.body ? c.delta : Math.round(c.to) - Math.round(c.from), r)}</b>
                <span className="yo-ab" role="img" aria-label={`${r.name}: from ${r.fmt(c.from)} to ${r.fmt(c.to)}`}><span>{r.fmt(c.from)}</span><svg width="26" height="12" viewBox="0 0 26 12" fill="none" stroke="#d9d0a6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 6h23M19 1l5 5-5 5" /></svg><span>{r.fmt(c.to)}</span></span>
              </>
            ) : (
              <b className="none">{r.body ? (all.size ? 'One reading so far. The next shows the change.' : 'No reading yet') : only === undefined ? 'Not logged' : `${r.fmt(only)} lately. Needs 60 days to compare.`}</b>
            )}
          </div>
        );
      })}
      <p className="yo-p yo-soft">Weight and waist are your first and latest readings. The rest compare your first 30 days with your last 30 full days.</p>
    </Field>
  );
}
