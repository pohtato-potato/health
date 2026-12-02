import { DecField } from '../ui/controls';

/**
 * The waist in the morning log, on the days it is due (Monday, until a reading is in for the week): two optional
 * inch fields next to the weigh-in. Leaving them empty saves nothing.
 */
export function MorningWaist({ tucked, relaxed, lastTucked, lastRelaxed, onTucked, onRelaxed }: {
  tucked: number | undefined;
  relaxed: number | undefined;
  lastTucked?: number;
  lastRelaxed?: number;
  onTucked: (v: number | undefined) => void;
  onRelaxed: (v: number | undefined) => void;
}) {
  return (
    <div className="k-panel ml-waist" style={{ '--ink': 'var(--k-pearl)' } as React.CSSProperties}>
      <b className="ml-wlb">Waist</b>
      <div className="k-q">At the navel, after the loo, before food.</div>
      <div className="grid2">
        <label className="flabel">
          <span className="lbl">Tucked</span>
          <DecField value={tucked} onChange={onTucked} placeholder={lastTucked !== undefined ? String(lastTucked) : 'inches'} label="Waist, tucked, in inches" />
        </label>
        <label className="flabel">
          <span className="lbl">Relaxed</span>
          <DecField value={relaxed} onChange={onRelaxed} placeholder={lastRelaxed !== undefined ? String(lastRelaxed) : 'inches'} label="Waist, relaxed, in inches" />
        </label>
      </div>
      <div className="k-q">Leave it if you didn't measure. It stays on Today until it's in.</div>
    </div>
  );
}
