/** Compare two: any two measures over the same days. It takes over from Insights. */
import { useState } from 'react';
import { eventDates, naturalEvents } from '../../domain/insightCards';
import { COMPARE_KEYS, compareSeries, moveTogether, type CompareKey } from '../../domain/trackRules';
import { Field, HUE } from '../../look/Page';
import { useYou } from './data';
import { INK, Line, Ln, Loading, YouPage } from './kit';

const KEYS = Object.keys(COMPARE_KEYS) as CompareKey[];
const COLOUR: Record<CompareKey, string> = { steps: INK.steps, sleep: INK.sleep, protein: INK.protein, kcal: INK.kcal, weight: INK.weight };
const WORD = { together: 'They rise and fall together.', opposite: 'When one rises, the other tends to fall.', apart: 'No clear link between them yet.' };

function Choose({ label, value, not, set }: { label: string; value: CompareKey; not: CompareKey; set: (k: CompareKey) => void }) {
  return (
    <label className="yo-form" style={{ flex: '1 1 130px' }}>
      <span>{label}</span>
      <select value={value} onChange={(e) => set(e.target.value as CompareKey)}>
        {KEYS.filter((k) => k !== not).map((k) => <option key={k} value={k}>{COMPARE_KEYS[k]}</option>)}
      </select>
    </label>
  );
}

export function ComparePage() {
  const you = useYou();
  const [a, setA] = useState<CompareKey>('steps');
  const [b, setB] = useState<CompareKey>('weight');
  if (!you) return <Loading />;
  const s = compareSeries(a, b, { today: you.today, days: you.days, entries: you.entries });
  const link = moveTogether(s.a, s.b);
  const events = naturalEvents(you.days, you.settings, you.today).slice(0, 6);
  return (
    <YouPage title="Compare two" sub="Two measures over the same days" parent="/tracks">
      <div className="lk-pad">
        <div className="lk-acts"><Choose label="First, solid" value={a} not={b} set={setA} /><Choose label="Second, dashed" value={b} not={a} set={setB} /></div>
        {s.days.length > 1 ? (
          <>
            <div style={{ position: 'relative', margin: '16px 0' }}>
              <Line values={s.a} h={170} colour={COLOUR[a]} label={`${COMPARE_KEYS[a]} by day`} />
              <div style={{ position: 'absolute', inset: 0 }}><Line values={s.b} h={170} colour={COLOUR[b]} dashed label={`${COMPARE_KEYS[b]} by day`} /></div>
            </div>
            <h2>{link ? WORD[link] : 'Too few days to say yet.'}</h2>
            <p className="yo-p">From {s.days.length} days with both, in the last 60. Each line has its own scale. This shows a pattern, not a cause.</p>
          </>
        ) : <p className="yo-p">No days yet with both of these logged.</p>}
      </div>
      {events.length > 0 && (
        <Field name="When life changed things" hue={HUE.meal}>
          {events.map((e) => <Ln key={e.from} name={`${e.name}, ${eventDates(e)}`} sub={e.line ?? e.needed} />)}
        </Field>
      )}
    </YouPage>
  );
}
