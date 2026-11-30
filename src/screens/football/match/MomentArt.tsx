// The painting behind a matchday moment (Phase 3, task 3). `momentArt` (football/art/matchArt.ts) decides which one;
// this draws it full-bleed behind the moment's own words. A painting that will not load draws nothing, so the screen
// is today's screen. `backdrop: true` (a home night before the roof stands) dims it behind the drawn graphics.
import type { ReactNode } from 'react';
import { Painting } from '../../../ui/Painting';
import { momentArt, type Moment } from '../../../football/art/matchArt';
import { useBuiltIds } from '../../../football/store/hooks';
import type { FbSave } from '../../../football/store/tables';
import '../../../styles/goal-recipe.css';

export interface MomentPaint { id: string; backdrop: boolean }

/** The painting for one moment of one match. `built` lets a caller or a test hand over the built bundle ids. */
export function useMomentArt(moment: Moment | undefined, o: { save: Pick<FbSave, 'moved'>; home: boolean; oppId: string; matchId: string; built?: readonly string[] }): MomentPaint | undefined {
  const live = useBuiltIds();
  const done = o.built ?? live;
  // Until the built list has loaded the home paintings could pick the wrong stage, so wait.
  if (!moment || !done) return undefined;
  return momentArt({ moment, home: o.home, moved: Boolean(o.save.moved), done, oppId: o.oppId, matchId: o.matchId });
}

/** Full-bleed behind the words. Absolutely placed: the page that holds it is its own stacking context. */
export function MomentBackdrop({ art, tone }: { art?: MomentPaint; tone?: 'rose' | 'plain' }): ReactNode {
  if (!art) return null;
  return (
    <div className={['mp-back', art.backdrop ? 'dim' : 'full', tone === 'rose' && 'rose'].filter(Boolean).join(' ')} data-art={art.id} aria-hidden="true">
      <Painting id={art.id} className="mp-img" eager fallback={null} />
    </div>
  );
}
