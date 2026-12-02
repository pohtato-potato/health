import type { CSSProperties } from 'react';
import { checkInRows } from '../../domain/strengthReadings';
import type { Measurement } from '../../domain/types';
import { Sect } from '../../ui/kit/Kit';

/** Shape: the arms and the strength retest from the check-in, each latest value with its change since the previous reading. */
export function CheckInReadings({ measurements }: { measurements: Pick<Measurement, 'date' | 'at' | 'armL' | 'armR' | 'hangSeconds' | 'chinUps'>[] }) {
  const rows = checkInRows(measurements);
  return (
    <>
      <Sect>Arms and strength</Sect>
      {rows.length === 0 ? (
        <div className="k-panel"><span className="k-q">Arms, the hang and chin-ups are entered at the check-in, every four weeks.</span></div>
      ) : (
        <div className="k-panel k-rows" style={{ '--ink': 'var(--apricot)' } as CSSProperties}>
          {rows.map((r) => (
            <div key={r.key} className="k-rowl"><span>{r.label}</span><b>{r.value}</b><span className="k-q">{r.change}</span></div>
          ))}
        </div>
      )}
    </>
  );
}
