// The painting behind Tonight's hero. When the id changes (the rings woke the ground) the old painting stays mounted
// under the new one until the new one has faded in (1.2 s, expo-out), so there is never an empty frame.
import { useEffect, useState, type ReactNode } from 'react';
import { Painting } from '../../ui/Painting';

export const WAKE_MS = 1200;

export function WakeArt({ id, fallback }: { id: string; fallback?: ReactNode }) {
  const [st, setSt] = useState<{ cur: string; prev: string | null }>({ cur: id, prev: null });
  if (st.cur !== id) setSt({ cur: id, prev: st.cur === id ? null : st.cur });
  useEffect(() => {
    if (!st.prev) return;
    const h = setTimeout(() => setSt((s) => ({ ...s, prev: null })), WAKE_MS + 100);
    return () => clearTimeout(h);
  }, [st.prev, st.cur]);
  const layers = [st.prev, st.cur].filter((x, i, a): x is string => Boolean(x) && a.indexOf(x) === i);
  return (
    <div className="lth-art">
      {layers.map((l) => (
        <div key={l} className="lth-art-l"><Painting id={l} eager fallback={l === st.cur ? fallback : undefined} /></div>
      ))}
    </div>
  );
}
