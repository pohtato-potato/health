import { useEffect, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { HOME_AIM, Light, type Aim, type Follow } from './Light';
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
  const live = useRef<Follow>({ y: 0, wake: () => {} });
  // One look at the page per scroll frame: which names are stuck, which sections have come into view, and where the light goes.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let id = 0;
    const look = () => {
      id = 0;
      const inner = el.querySelector<HTMLElement>('.lk-in')!, w = el.clientWidth || 390;
      live.current.y = Math.max(0, inner.scrollTop - inner.getBoundingClientRect().top) / w;
      let at: HTMLElement | undefined, top = 0;
      for (const f of el.querySelectorAll<HTMLElement>('.lk-fld')) {
        const r = f.getBoundingClientRect();
        f.querySelector('.lk-nm')?.toggleAttribute('data-stuck', r.top < 0 && r.bottom > 0);
        if (r.top < window.innerHeight * 0.9 && r.bottom > 0) f.setAttribute('data-on', '');
        if (r.top <= 230) { at = f; top = r.top; }
      }
      const h = follow && at && getComputedStyle(at).getPropertyValue('--h').trim();
      live.current.aim = h ? { c: h, at: [0.12, Math.max(0.02, top / w + 0.1)], power: 0.95 } : undefined;
      live.current.wake(0.6);
    };
    const on = () => { id ||= requestAnimationFrame(look); };
    look();
    window.addEventListener('scroll', on, { passive: true, capture: true });
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(on);
    ro?.observe(el.querySelector('.lk-in')!);
    return () => { window.removeEventListener('scroll', on, { capture: true }); ro?.disconnect(); cancelAnimationFrame(id); };
  }, [follow]);
  return (
    <div ref={ref} className={`lk${className ? ` ${className}` : ''}`} aria-label={label}>
      <Light aim={aim} flash={flash} follow={live} />
      <div ref={scrollRef} className="lk-in">{children}</div>
    </div>
  );
}

/** A section with its own colour and a name that sticks while you read it. */
export function Field({ name, hue, end, children, id, className }: { name: ReactNode; hue: string; end?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return (
    <section id={id} className={`lk-fld${className ? ` ${className}` : ''}`} style={{ '--h': hue } as CSSProperties}>
      <div className="lk-nm">
        <h2>{name}</h2>
        {end}
      </div>
      {children}
    </section>
  );
}
