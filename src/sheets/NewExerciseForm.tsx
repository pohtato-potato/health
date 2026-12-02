import { useState } from 'react';
import { FAMILY_CHOICES } from '../domain/exerciseLibrary';
import type { LoadKind } from '../domain/plan';
import type { NewExercise } from '../domain/planEdit';
import { IntField } from '../ui/controls';

/** Load kinds in plain words. */
export const LOAD_WORDS: Record<LoadKind, string> = {
  pair: 'Two dumbbells',
  single: 'One dumbbell',
  body: 'Bodyweight',
  band: 'Band',
  barbell: 'Barbell',
  stack: 'Machine or cable',
  plates: 'Plates on a machine',
  assist: 'Assisted machine',
};

/** Name, how it is loaded, what a set counts, the sets and the range, and what it trains. */
export function NewExerciseForm({ onMake, label = 'Make it' }: { onMake: (e: NewExercise) => void; label?: string }) {
  const [name, setName] = useState('');
  const [load, setLoad] = useState<LoadKind>('stack');
  const [measure, setMeasure] = useState<NewExercise['measure']>('reps');
  const [sets, setSets] = useState<number | undefined>(3);
  const [lo, setLo] = useState<number | undefined>(8);
  const [hi, setHi] = useState<number | undefined>(12);
  const [family, setFamily] = useState<string>('');
  const ok = name.trim().length > 0 && !!sets && !!lo && !!hi;
  const unit = measure === 'seconds' ? 'seconds' : measure === 'steps' ? 'steps' : 'reps';
  return (
    <div className="col gap12">
      <label className="flabel">
        <span className="lbl">Name</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Cable crunch" spellCheck autoCapitalize="sentences" aria-label="Exercise name" />
      </label>
      <div className="flabel">
        <span className="lbl">Loaded with</span>
        <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-start' }} role="radiogroup" aria-label="Loaded with">
          {(Object.keys(LOAD_WORDS) as LoadKind[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={load === k} className={`chip sm${load === k ? ' on' : ''}`} onClick={() => setLoad(k)}>
              {LOAD_WORDS[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="flabel">
        <span className="lbl">A set counts</span>
        <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-start' }} role="radiogroup" aria-label="A set counts">
          {(['reps', 'seconds', 'steps'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={measure === m} className={`chip sm${measure === m ? ' on' : ''}`} onClick={() => setMeasure(m)}>
              {m === 'reps' ? 'Reps' : m === 'seconds' ? 'Seconds held' : 'Steps'}
            </button>
          ))}
        </div>
      </div>
      <div className="grid2">
        <label className="flabel">
          <span className="lbl">Sets</span>
          <IntField value={sets} onChange={setSets} placeholder="3" label="Sets" />
        </label>
        <span />
        <label className="flabel">
          <span className="lbl">From, {unit}</span>
          <IntField value={lo} onChange={setLo} placeholder="8" label={`Lowest ${unit}`} />
        </label>
        <label className="flabel">
          <span className="lbl">To, {unit}</span>
          <IntField value={hi} onChange={setHi} placeholder="12" label={`Highest ${unit}`} />
        </label>
      </div>
      <div className="flabel">
        <span className="lbl">Trains (optional)</span>
        <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-start' }} role="radiogroup" aria-label="What it trains">
          {FAMILY_CHOICES.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={family === f.id} className={`chip sm${family === f.id ? ' on' : ''}`} onClick={() => setFamily(family === f.id ? '' : f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <span className="t13 q lh">Sets per muscle and the muscle map count it by this.</span>
      </div>
      <button
        type="button"
        className="btn lg block"
        disabled={!ok}
        onClick={() => onMake({ name, load, measure, sets: sets!, range: [lo!, hi!], ...(family ? { family } : {}) })}
      >
        {label}
      </button>
    </div>
  );
}
