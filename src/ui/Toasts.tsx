import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export interface ToastInput {
  kicker?: string;
  text: string;
  sub?: string;
  tone?: 'plain' | 'gold' | 'sage' | 'lavender';
  /** A coloured dot, for achievements: filled, or dashed for a secret. */
  dot?: { color: string; dashed?: boolean };
  action?: { label: string; run: () => void };
  ms?: number;
  onTap?: () => void;
  /** Extra content under the words, such as the morning's ticked parts. */
  body?: ReactNode;
}

interface ToastItem extends ToastInput {
  id: number;
  born: number;
}

/** Called when Undo is tapped within five seconds, for an achievement. */
let onFastUndo: (() => void) | undefined;
export function setFastUndoHandler(fn: () => void) {
  onFastUndo = fn;
}

const Ctx = createContext<(t: ToastInput) => void>(() => {});

export function useToast() {
  return useContext(Ctx);
}

/** Which waiting pop-up is up: the newest one offering an action (Undo can't wait), else the oldest. */
export const upNext = <T extends { action?: unknown }>(items: T[]): T | undefined => [...items].reverse().find((t) => t.action) ?? items[0];

/** Small moments slide in at the top, one at a time, each for four seconds from when it shows. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);

  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);

  const show = useCallback(
    (t: ToastInput) => {
      const id = next.current++;
      setItems((xs) => [...xs.slice(-5), { ...t, id, born: Date.now() }]);
    },
    [],
  );

  const up = upNext(items);
  const upMs = up && (up.ms ?? (up.action ? 6000 : 4000));
  useEffect(() => {
    if (up?.id === undefined) return;
    const timer = window.setTimeout(() => dismiss(up.id), upMs);
    return () => window.clearTimeout(timer);
  }, [up?.id, upMs, dismiss]);

  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {(up ? [up] : []).map((t) => (
          <div
            key={t.id}
            className={`toast${t.tone && t.tone !== 'plain' ? ` ${t.tone}` : ''}`}
            onClick={() => {
              if (t.onTap) {
                t.onTap();
                dismiss(t.id);
              } else if (!t.action) dismiss(t.id);
            }}
          >
            {t.dot && (
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  flexShrink: 0,
                  background: t.dot.dashed ? 'transparent' : t.dot.color,
                  border: t.dot.dashed ? `1.5px dashed ${t.dot.color}` : 0,
                }}
              />
            )}
            <div className="col gap2" style={{ minWidth: 0 }}>
              {t.kicker && (
                <span className="k" style={{ color: t.dot?.color ?? (t.tone === 'gold' ? 'var(--gold)' : t.tone === 'sage' ? 'var(--sage)' : t.tone === 'lavender' ? 'var(--lavender)' : 'var(--quiet)') }}>
                  {t.kicker}
                </span>
              )}
              <span className="v">{t.text}</span>
              {t.sub && <span className="x">{t.sub}</span>}
              {t.body}
            </div>
            {t.action && (
              <button
                type="button"
                className="act"
                onClick={(e) => {
                  e.stopPropagation();
                  if (t.action!.label === 'Undo' && Date.now() - t.born <= 5000) onFastUndo?.();
                  t.action!.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
