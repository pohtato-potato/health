import type { CSSProperties, ReactNode } from 'react';
import { fmt1, fmtInt } from '../../domain/format';
import type { DayCell, StorySlide } from '../../domain/monthStory';
import { CountUp } from '../../ui/you/CountUp';
import { Grades } from '../reports/Grades';

const LOOK: Record<StorySlide['kind'], { g: string; ink: string; title: (month: string) => string }> = {
  days: { g: '#ffb547', ink: '#2a1500', title: () => 'Your month' },
  perfect: { g: '#00a98f', ink: '#00201a', title: () => 'Perfect days' },
  road: { g: '#ff8a5c', ink: '#2a0c00', title: () => 'On the road' },
  gym: { g: '#3a1c8f', ink: '#ffffff', title: () => 'In the gym' },
  versus: { g: '#1558d6', ink: '#ffffff', title: () => 'Against last month' },
  shape: { g: '#7fe3d0', ink: '#00231c', title: () => 'Waist and shape' },
  club: { g: '#ffc94d', ink: '#2a1500', title: () => 'The club' },
  best: { g: '#c01a66', ink: '#ffffff', title: () => 'Your best day' },
  next: { g: '#c2b2ff', ink: '#160a3d', title: () => 'One thing for next month' },
};

function Big({ text }: { text: string }) {
  const m = /^(\D*)([\d,]+)(.*)$/.exec(text);
  if (!m) return <>{text}</>;
  const to = Number(m[2].replace(/,/g, ''));
  return <CountUp to={to} fmt={(n) => `${m[1]}${fmtInt(n)}${m[3]}`} />;
}

/** The month's days as a calendar whose squares light up one after another in their tier's colour, and the same in words. */
function Calendar({ cal }: { cal: DayCell[] }) {
  const count = { all: 0, some: 0, none: 0, blank: 0 };
  for (const c of cal) {
    if (c === 'later') continue;
    if (!c) count.blank++;
    else if (c.closed >= c.of) count.all++;
    else if (c.closed) count.some++;
    else count.none++;
  }
  const words = [['Every ring', count.all], ['Some rings', count.some], ['No rings', count.none], ['Not logged', count.blank]].filter(([, n]) => n);
  return (
    <>
      <div className="yu-st-cal" aria-hidden="true">
        {cal.map((c, n) => {
          // Board W8: on the wash, white for every ring, plum for some, dark for none; the chips say the same in words.
          const cls = c === 'later' ? ' later' : !c ? ' blank' : c.closed >= c.of ? ' all' : c.closed ? ' some' : ' none';
          return <i key={n} className={`yu-st-d${cls}`} style={{ '--i': n } as CSSProperties} />;
        })}
      </div>
      <div className="yu-st-chips">{words.map(([w, n]) => <span key={w}>{w}: {n}</span>)}</div>
    </>
  );
}

function Extra({ slide, month, onReport }: { slide: StorySlide; month: string; onReport?: () => void }): ReactNode {
  switch (slide.kind) {
    case 'days': return <Calendar cal={slide.cal} />;
    case 'perfect': case 'road': case 'club':
      return slide.chips.length ? <div className="yu-st-chips">{slide.chips.map((c) => <span key={c}>{c}</span>)}</div> : null;
    case 'gym':
      return slide.bests.length ? <div className="yu-st-rows">{slide.bests.map((b) => <div key={b.name}><span>{b.name}</span><b>{b.kg === null ? 'New best' : `${fmtInt(b.kg)} kg`}{b.up !== undefined && <em className="yu-st-up">+{fmt1(b.up).replace(/\.0$/, '')} kg</em>}</b></div>)}</div> : null;
    case 'versus':
      return <div className="yu-st-rows">{slide.rows.map((r) => <div key={r.area}><span>{r.area}</span><b>{r.now} <em>{r.up ? 'up' : 'down'} from {r.was}</em></b></div>)}</div>;
    case 'next':
      return (
        <>
          <Grades grades={slide.grades} />
          {onReport && <button type="button" className="yu-st-go" onClick={onReport} data-month={month}>Read the full report</button>}
        </>
      );
    default: return null;
  }
}

/** One story slide's frame: progress bars on top, a colour wash, one huge number that rises in, its line, then Back and Next. */
export function StoryFrame({ g, ink = '#140f22', title, at, of, big, say, wordy, road, extra, onNext, onBack, onClose }: {
  g: string; ink?: string; title: string; at: number; of: number; big: string; say: ReactNode; wordy?: boolean; road?: boolean; extra?: ReactNode; onNext: () => void; onBack: () => void; onClose: () => void;
}) {
  const last = at === of - 1;
  return (
    <div className="yu-st" style={{ '--g': g, '--ink': ink } as CSSProperties}>
      {road && <svg className="yu-st-road" key={`r${at}`} viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true"><path d="M-10 200 C80 120 120 190 200 120 S320 40 410 20" pathLength={1} /></svg>}
      <div className="yu-st-bars" aria-hidden="true">{Array.from({ length: of }, (_, n) => <i key={n} className={n <= at ? 'on' : undefined} />)}</div>
      <div className="yu-st-top">
        <h1>{title}</h1>
        <span>{at + 1} of {of}</span>
        <button type="button" className="yu-st-x" onClick={onClose} aria-label="Close the story">Close</button>
      </div>
      <div className="yu-st-b" key={at} aria-live="polite">
        <p className="yu-st-n"><b className={wordy ? 'w' : undefined}><Big text={big} /></b><span className="yu-st-say">{say}</span></p>
        {extra}
      </div>
      <div className="yu-st-nav">
        <button type="button" onClick={onBack} disabled={at === 0}>Back</button>
        {last ? <button type="button" className="on" onClick={onClose}>Done</button> : <button type="button" className="on" onClick={onNext}>Next</button>}
      </div>
    </div>
  );
}

/** The month's story, one slide at a time. */
export function StorySlideView({ slide, at, of, month, onNext, onBack, onClose, onReport }: {
  slide: StorySlide; at: number; of: number; month: string; onNext: () => void; onBack: () => void; onClose: () => void; onReport?: () => void;
}) {
  const look = LOOK[slide.kind];
  return <StoryFrame g={look.g} ink={look.ink} title={look.title(month)} at={at} of={of} big={slide.big} say={slide.say} wordy={slide.kind === 'next'} extra={<Extra slide={slide} month={month} onReport={onReport} />} onNext={onNext} onBack={onBack} onClose={onClose} />;
}
