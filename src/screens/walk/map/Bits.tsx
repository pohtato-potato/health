import type { ReactNode } from 'react';
import { back } from '../../../router';
import { KIND_PATHS, type PlaceKind } from '../../../walk/map/kinds';

/** The small drawing for a kind of place. Its word is always written beside it. */
export function Glyph({ kind, size = 30 }: { kind: PlaceKind; size?: number }) {
  return (
    <svg className="wk-glyph" width={size} height={size} viewBox="0 0 92 90" fill="none" stroke="currentColor" strokeWidth={size > 60 ? 4 : 6.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: KIND_PATHS[kind] }} />
  );
}

export function Chevron({ left }: { left?: boolean }) {
  return (
    <svg className="wk-chev" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={left ? 'M13 3 6 10l7 7' : 'M7 3l7 7-7 7'} />
    </svg>
  );
}

/** A Walk page's head: the way back, the title and one line under it. */
export function Head({ title, sub, to = '/walk' }: { title: string; sub?: ReactNode; to?: string }) {
  return (
    <header className="wk-head">
      <button type="button" className="wk-btn wk-backbtn" aria-label="Back" onClick={() => back(to)}>
        <Chevron left />
      </button>
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </header>
  );
}

/** A section with its title, and at most one small action beside it. */
export function Section({ title, aside, tone, children }: { title: string; aside?: ReactNode; tone: 'good' | 'warm' | 'sky' | 'peach'; children: ReactNode }) {
  return (
    <section className={`wk-sec t-${tone}`}>
      <div className="wk-sec-head">
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A bar of progress. The numbers beside it say the same thing. */
export const Bar = ({ done }: { done: number }) => (
  <span className="wk-bar" aria-hidden="true">
    <i style={{ width: `${Math.max(0, Math.min(1, done)) * 100}%` }} />
  </span>
);

/** A page with nothing on it yet: a lit drawing, what will be here, and the way on. */
export function Empty({ title, line, kind, action, onAction, children }: { title: string; line: ReactNode; kind: PlaceKind; action: string; onAction: () => void; children?: ReactNode }) {
  return (
    <>
      <Head title={title} />
      <div className="wk-art on">
        <Glyph kind={kind} size={160} />
      </div>
      <div className="wk-empty">
        <p>{line}</p>
        {children}
        <button type="button" className="wk-btn main wide" onClick={onAction}>
          {action}
        </button>
      </div>
    </>
  );
}
