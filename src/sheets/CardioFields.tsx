import { CARDIO_KINDS, CARDIO_NAMES, countsAsSteps, editCardio, stepsOfCardio, type CardioDraft } from '../domain/cardio';
import { fmtInt } from '../domain/format';
import { DecField } from '../ui/controls';

/**
 * The cardio form: treadmill, walk, cycle or cross-trainer, with time, distance, speed and incline. Type any two of
 * time, distance and speed and the third fills itself in.
 */
export function CardioFields({ value, onChange }: { value: CardioDraft; onChange: (d: CardioDraft) => void }) {
  const steps = stepsOfCardio(value);
  return (
    <div className="col gap12">
      <div className="row wrap" style={{ gap: 8, justifyContent: 'flex-start' }} role="radiogroup" aria-label="Kind of cardio">
        {CARDIO_KINDS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={value.kind === k} className={`chip sm${value.kind === k ? ' on' : ''}`} onClick={() => onChange({ ...value, kind: k })}>
            {CARDIO_NAMES[k]}
          </button>
        ))}
      </div>
      <div className="grid2">
        <label className="flabel">
          <span className="lbl">Minutes</span>
          <DecField value={value.minutes} onChange={(v) => onChange(editCardio(value, 'minutes', v))} placeholder="30" label="Minutes" />
        </label>
        <label className="flabel">
          <span className="lbl">Distance, km</span>
          <DecField value={value.km} onChange={(v) => onChange(editCardio(value, 'km', v))} placeholder="3" label="Distance in kilometres" />
        </label>
        <label className="flabel">
          <span className="lbl">Speed, km/h</span>
          <DecField value={value.speedKmh} onChange={(v) => onChange(editCardio(value, 'speedKmh', v))} placeholder="6" label="Speed in kilometres an hour" />
        </label>
        <label className="flabel">
          <span className="lbl">Incline, %</span>
          <DecField value={value.inclinePct} onChange={(inclinePct) => onChange({ ...value, inclinePct })} placeholder="0" label="Incline in percent" />
        </label>
      </div>
      <span className="t13 q lh">
        Type any two of minutes, distance and speed; the third fills in.
        {countsAsSteps(value.kind) && steps > 0 ? ` Adds about ${fmtInt(steps)} steps to the day.` : ''}
      </span>
    </div>
  );
}
