import { useRef, useState, type ReactNode } from 'react';

export const HOLD_MS = 600;
/** A drag this far is a scroll, not a hold. */
const SLIP = 12;

/**
 * A row ticked by holding it for 0.6 s, and unticked by holding again, so a brush never changes it.
 * Enter, Space or a screen reader's activate toggles at once.
 */
export function Hold({ name, on, note, onToggle }: { name: ReactNode; on: boolean; note?: ReactNode; onToggle: () => void }) {
  const [holding, setHolding] = useState(false);
  const press = useRef<{ x: number; y: number; t: number } | null>(null);
  const stop = () => {
    if (press.current) window.clearTimeout(press.current.t);
    press.current = null;
    setHolding(false);
  };
  return (
    <button
      type="button"
      className={`lk-ln lk-hold${holding ? ' holding' : ''}`}
      aria-pressed={on}
      aria-label={`${typeof name === 'string' ? name : ''}, ${on ? 'done' : 'to do'}. Hold to ${on ? 'undo' : 'tick'}`}
      onPointerDown={(e) => {
        stop();
        setHolding(true);
        press.current = { x: e.clientX, y: e.clientY, t: window.setTimeout(() => { stop(); navigator.vibrate?.(12); onToggle(); }, HOLD_MS) };
      }}
      onPointerMove={(e) => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLIP) stop(); }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => e.detail === 0 && onToggle()}
    >
      <span>{name}{note && <small>{note}</small>}</span>
      <span className="lk-tick" aria-hidden="true">
        {on && <svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </span>
    </button>
  );
}
