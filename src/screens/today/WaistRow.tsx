/** The waist still due after the morning log is saved: a small row under Next, like "Weigh-in to come". */
export function WaistRow({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="k-panel flat td-weighrow" style={{ '--ink': 'var(--k-pearl)' } as React.CSSProperties}>
      <span><b>Waist to come</b> <span className="k-q">Monday’s reading, at the navel.</span></span>
      <button type="button" className="k-act sm quiet" onClick={onAdd}>Add it</button>
    </div>
  );
}
