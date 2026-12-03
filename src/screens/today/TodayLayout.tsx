import type { CSSProperties, ReactNode } from 'react';
import { Scene } from '../../ui/Scene';

/** The theme's four ring inks as page variables, for the aurora, the panel bars and the ring bars (board seven). */
export function panelVars(inks: readonly string[]): CSSProperties {
  return Object.fromEntries(inks.slice(0, 4).map((c, i) => [`--td-i${i + 1}`, c])) as CSSProperties;
}

/** One of Home's panels (board six, Home C): a labelled header bar with an optional status chip, then its body. */
export function TodayPanel({ id, title, chip, chipInk, className, action, children }: { id: string; title: string; chip?: ReactNode; chipInk?: string; className?: string; /** A button at the end of the header bar. */ action?: ReactNode; children: ReactNode }) {
  return (
    <section className={`td-panel${className ? ` ${className}` : ''}`} aria-labelledby={`td-panel-${id}`}>
      <header className="td-panel-bar">
        <h2 className="td-panel-title" id={`td-panel-${id}`}>{title}</h2>
        {chip && (
          <span className="td-pchip" style={chipInk ? ({ '--c': chipInk } as CSSProperties) : undefined}>
            {chip}
          </span>
        )}
        {action}
      </header>
      <div className="td-panel-body">{children}</div>
    </section>
  );
}

/** The painting that leads Today and how it is graded (desaturated while rings are open, colour as they close). */
export interface TodayScene {
  /** A painting id from the art manifest (`walk-${region}-day|night`); none leaves the plain ground. */
  painting?: string;
  alt?: string;
  grade: string;
  /** Rings closed (0 to 4): the grade's step, for the CSS and for tests. */
  closed: number;
  /** A ring moment is playing: the painting steps up from the grade before (`from`), or washes gold. */
  moment?: { kind: 'ring' | 'perfect'; id: number; from: string; gold?: string };
}

/**
 * Today (art-led redesign, spec 3, board 5): the painting leads, edge to edge, up behind the status bar. "Today",
 * the date and the stretch sit over its sky, the rings in the sky under them, the four numbers on its foot, then the
 * painting fades into one plain page. Below it, top to bottom: Next, banners and the record night, last night and
 * tonight's strip, meals, the season, On this day, the log with Up next, tonight's chances, the checklist, and Close
 * the day at the end.
 */
export function TodayLayout(p: { scene?: TodayScene; walk?: ReactNode; status?: ReactNode; due?: ReactNode; banner?: ReactNode; line: ReactNode; season?: ReactNode; rings: ReactNode; moment: ReactNode; football?: ReactNode; meals?: ReactNode; onThisDay?: ReactNode; next: ReactNode; shape?: ReactNode; checklist?: ReactNode; fx?: ReactNode; log: ReactNode; handle: ReactNode; overlays?: ReactNode; before?: ReactNode; light?: CSSProperties; glow?: boolean }) {
  const sc = p.scene;
  const m = sc?.moment;
  const vars = m ? ({ '--grade-from': m.from, '--grade-to': sc!.grade, ...(m.gold ? { '--grade-gold': m.gold } : null) } as CSSProperties) : undefined;
  return (
    <>
      {p.before}
      {p.overlays}
      <div className={`page td-page k-page k-light today${p.glow ? ' td-glow' : ''}`} style={p.light}>
        {p.fx}
        {p.walk}
        <div className="td-top" style={vars} data-closed={sc?.closed}>
          <Scene
            painting={sc?.painting ?? ''}
            focal="40% 40%"
            height="auto"
            grade={sc?.grade}
            alt={sc?.alt}
            decorative={!sc?.alt}
            scrim
            className={`td-scene${m ? (m.kind === 'perfect' ? ' golden' : ' stepping') : ''}`}
          >
            {p.line}
            {p.rings}
          </Scene>
        </div>
        {p.banner}
        {p.moment}
        {p.next}
        {p.football}
        {p.meals}
        {p.status}
        {p.due}
        {p.season}
        {p.onThisDay}
        {p.log}
        {p.shape}
        {p.checklist}
        {/* The moon button closes the page, in the flow: nothing fixed covers content at any scroll (design check). */}
        {p.handle}
      </div>
    </>
  );
}
