// The trophy lift (Phase 3, task 9; board 12's played lift): the painting rises, a gold light fills it and the trophy's
// name stamps in gold. It is played once, where the trophy is won: the cup-won page and a league title on the season
// change. Gold is earned, so nothing here is used for a trophy you do not hold. All motion is CSS (no timers).
// A painting that will not load draws nothing, so the page is today's page.
import { useState, type ReactNode } from 'react';
import { trophyArt } from '../../../football/art/matchArt';
import { paintingUrl } from '../../../ui/Painting';
import '../../../styles/trophy-lift.css';

export interface Lift { id: string | undefined; fail: () => void; skipped: boolean; skip: () => void }

/** The lift painting for a trophy's name or id, or nothing (no art, or it failed to load). */
export function useLift(name: string | undefined): Lift {
  const [failed, setFailed] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const id = name ? trophyArt(name, 'lift') : undefined;
  return { id: failed ? undefined : id, fail: () => setFailed(true), skipped, skip: () => setSkipped(true) };
}

/** Full-bleed behind the page's words. The page must be the stacking context (see trophy-lift.css). */
export function TrophyLift({ lift, name }: { lift: Lift; name: string }): ReactNode {
  const src = lift.id ? paintingUrl(lift.id) : null;
  if (!lift.id || !src) return null;
  return (
    <div className={lift.skipped ? 'tl-lift tl-skip' : 'tl-lift'} data-art={lift.id} aria-hidden="true" onClick={lift.skip}>
      <img className="tl-img" src={src} alt="" decoding="async" onError={lift.fail} />
      <i className="tl-glow" />
      <b className="tl-stamp">{name}</b>
    </div>
  );
}

/** The page's words. With a lift they are held back for its opening beat (tl-hold, then a fade in); a tap on the lift skips
 *  the beat. With no lift this is today's page: the children, with no wrapper, no hold and no delay. */
export function LiftBody({ lift, children }: { lift: Lift; children: ReactNode }): ReactNode {
  if (!lift.id) return children;
  return <div className={lift.skipped ? 'tl-body' : 'tl-body tl-hold'}>{children}</div>;
}
