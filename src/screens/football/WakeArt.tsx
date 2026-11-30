// The painting behind Tonight's hero. When the id changes (the rings woke the ground) the old painting stays mounted
// under the new one until the new one has faded in (1.2 s, expo-out), so there is never an empty frame.
import { useEffect, useState, type ReactNode } from 'react';
import { Painting, paintingUrl } from '../../ui/Painting';

export const WAKE_MS = 1200;

export function WakeArt({ id, fallback }: { id: string; fallback?: ReactNode }) {
  const [st, setSt] = useState<{ cur: string; prev: string | null }>({ cur: id, prev: null });
  if (st.cur !== id) setSt({ cur: id, prev: st.cur });
  useEffect(() => {
    if (!st.prev) return;
    // The old painting stays until the new one has loaded and then had its full fade.
    let h: ReturnType<typeof setTimeout> | undefined;
    let dead = false;
    const start = () => { if (!dead && h === undefined) h = setTimeout(() => setSt((s) => ({ ...s, prev: null })), WAKE_MS + 100); };
    const url = paintingUrl(st.cur);
    if (!url || typeof Image === 'undefined') start();
    else { const im = new Image(); im.onload = start; im.onerror = start; im.src = url; if (im.complete) start(); }
    return () => { dead = true; if (h !== undefined) clearTimeout(h); };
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
