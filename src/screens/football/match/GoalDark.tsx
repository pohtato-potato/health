// A goal, "From the dark" (art-led redesign, spec 6.3; board 5). About four seconds, in this order, all timed in CSS from
// the `--g-*` delays this sets from GOAL_MS: the screen drops to near-black, warm light rises from the away end, a thin
// ring of light opens and the crest rises through it, the minute and the scorer's line appear, the score lands with one
// heavy beat the whole screen feels (and the haptic), then the celebration painting rises behind with a slow push in.
// No bursts, confetti or comic shapes. Their goal is the same staging in the rose ink with their crest. The score bug
// stays in the corner and the scorer's digit drops in heavily at the beat. Nothing here reads reduced-motion (owner's
// standing rule).
import { useEffect, type CSSProperties } from 'react';
import type { BugSide } from './Broadcast';
import { CornerBug, type BugDrop } from './Corner';
import { MomentBackdrop, type MomentPaint } from './MomentArt';
import '../../../styles/match-art.css';

/** When each beat starts, ms from the first frame. Strictly in order; `end` is when the painting has finished rising. */
export const GOAL_MS = { dark: 0, light: 150, ring: 450, crest: 700, line: 1300, beat: 2000, paint: 2400, end: 4000 } as const;
export const GOAL_INK = { us: 'var(--res-win)', them: 'var(--res-loss)' } as const;

export interface GoalDarkProps {
  art?: MomentPaint;
  /** Their goal: the rose ink and their crest. */
  theirs?: boolean;
  minute: number;
  /** The scorer's line, or the words for their goal. */
  line: string;
  /** A small tag above the line (Late winner, Hat-trick, Screamer). */
  tag?: string;
  /** The scoring club's crest, as svg markup. */
  crest: string;
  /** The score bug's two sides, home first, with the score after the goal. */
  sides: [BugSide, BugSide];
  drop: BugDrop;
  /** The haptic: called once, at the beat. */
  onBeat?: () => void;
  onOn: () => void;
}

export function GoalDark({ art, theirs, minute, line, tag, crest, sides, drop, onBeat, onOn }: GoalDarkProps) {
  useEffect(() => {
    const t = setTimeout(() => onBeat?.(), GOAL_MS.beat);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = {
    '--mx-ink': theirs ? GOAL_INK.them : GOAL_INK.us,
    '--g-light': `${GOAL_MS.light}ms`, '--g-ring': `${GOAL_MS.ring}ms`, '--g-crest': `${GOAL_MS.crest}ms`, '--g-line': `${GOAL_MS.line}ms`,
    '--g-beat': `${GOAL_MS.beat}ms`, '--g-paint': `${GOAL_MS.paint}ms`, '--g-end': `${GOAL_MS.end}ms`,
  } as CSSProperties;
  return (
    <div className={`mx-goal ${theirs ? 'them' : 'us'}`} style={style} role="alert" aria-label={`${theirs ? 'They score' : 'Goal'}, ${minute} minutes, ${sides[0].name} ${sides[0].n}, ${sides[1].name} ${sides[1].n}`}>
      <div className="mx-gpaint"><MomentBackdrop art={art} tone={theirs ? 'rose' : 'plain'} /></div>
      <i className="mx-gdark" aria-hidden="true" />
      <i className="mx-glight" aria-hidden="true" />
      <div className="mx-gstack">
        <div className="mx-gmark">
          <i className="mx-gring" aria-hidden="true" />
          <span className="mx-gcrest" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crest }} />
        </div>
        <div className="mx-gtext">
          <b className="mx-gmin fig">{minute}′</b>
          {tag && <span className="mx-gtag">{tag}</span>}
          <p className="mx-gline">{line}</p>
        </div>
        <b className="mx-gscore fig" aria-hidden="true">{sides[0].n}–{sides[1].n}</b>
      </div>
      <CornerBug sides={sides} minute={minute} drop={drop} />
      <button type="button" className="mx-gon" onClick={onOn}>Carry on</button>
    </div>
  );
}
