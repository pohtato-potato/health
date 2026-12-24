import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { HOME_AIM, Light, type Aim } from './Light';
import './look.css';

/** Section colours. Each section has its own. */
export const HUE = {
  list: '#93f0c8', next: '#9fd2ff', meal: '#ffc48a', day: '#d6ec94', night: '#c9bfff',
  prog: '#7fd8ff', back: '#ffbfe2', tool: '#c9dbe8', mom: '#8fd9ff', era: '#cdc3ff',
} as const;

/** The round back button every full page starts with. */
export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="lk-btn lk-back" aria-label={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}

/** A page top: the name, a line under it, and whatever sits at either end. It stays put when `stick` is set. */
export function PageTop({ title, sub, back, end, stick }: { title: ReactNode; sub?: ReactNode; back?: () => void; end?: ReactNode; stick?: boolean }) {
  return (
    <header className={`lk-hd${stick ? ' lk-stick' : ''}`}>
      {back && <BackButton onClick={back} />}
      <div className="lk-hd-name">
        <h1>{title}</h1>
        {sub && <small>{sub}</small>}
      </div>
      {end}
    </header>
  );
}

/**
 * A page in the new look: the living light behind it, leaning to the colour of whichever section is in view.
 * `scroller` is for pages that scroll inside themselves (a full-page sheet).
 */
export function LookPage({ children, aim = HOME_AIM, flash, className, scrollRef, follow = true, label }: { children: ReactNode; aim?: Aim; flash?: { colour: string; n: number }; className?: string; scrollRef?: Ref<HTMLDivElement>; follow?: boolean; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState<Aim>();
  useEffect(() => {
    const el = ref.current;
    if (!el || !follow) return;
    let id = 0;
    const look = () => {
      id = 0;
      const mid = window.innerHeight * 0.4;
      const hit = [...el.querySelectorAll<HTMLElement>('.lk-fld')].find((f) => { const r = f.getBoundingClientRect(); return r.top < mid && r.bottom > mid; });
      const h = hit && getComputedStyle(hit).getPropertyValue('--h').trim();
      setSeen(h ? { c: h, at: [0.32, 0.5] } : undefined);
    };
    const on = () => { id ||= requestAnimationFrame(look); };
    window.addEventListener('scroll', on, { passive: true, capture: true });
    return () => { window.removeEventListener('scroll', on, { capture: true }); cancelAnimationFrame(id); };
  }, [follow]);
  return (
    <div ref={ref} className={`lk${className ? ` ${className}` : ''}`} aria-label={label}>
      <Light aim={seen ?? aim} flash={flash} />
      <div ref={scrollRef} className="lk-in">{children}</div>
    </div>
  );
}

/** A section with its own colour and a name that sticks while you read it. */
export function Field({ name, hue, end, children, id, className }: { name: ReactNode; hue: string; end?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  const mark = useRef<HTMLSpanElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = mark.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 1), { threshold: [0, 1], rootMargin: '0px 0px 100000px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section id={id} className={`lk-fld${className ? ` ${className}` : ''}`} style={{ '--h': hue } as CSSProperties}>
      <span ref={mark} className="lk-mark" aria-hidden="true" />
      <div className={`lk-nm${stuck ? ' stuck' : ''}`}>
        <h2>{name}</h2>
        {end}
      </div>
      {children}
    </section>
  );
}
