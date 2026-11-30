// The ad-board band under Tonight's hero on home nights at Kaai 42 (Phase 2, Claude's call 8): a crop of the ad-board
// painting (the row of stand fronts across the far end), with up to three live sponsor names set in type over it.
// The painting's own lettering is only a guide, so each board gets a plate of ink that the name is set on.
import { useState, type CSSProperties } from 'react';
import type { FbSave } from '../../football/store/tables';
import { paintingUrl } from '../../ui/Painting';

export interface BoardName { name: string; own: boolean }

/** Your own sponsor first, then the live deals, the best payers first; three at most. */
export function adBoardNames(save: FbSave): BoardName[] {
  const live = (save.sponsors ?? []).filter((x) => x.since <= save.season && save.season - x.since < x.seasons).sort((a, b) => b.perSeason - a.perSeason);
  const own = save.ownSponsor?.name.trim();
  return [...(own ? [{ name: own, own: true }] : []), ...live.map((x) => ({ name: x.brand, own: false }))].slice(0, 3);
}

/** The five boards across the far stand, as a share of the painting's width. Names take the first, middle and last. */
const PLATES = [{ x: 6.5, w: 15.8 }, { x: 24.6, w: 12.4 }, { x: 39.3, w: 10.7 }, { x: 51.9, w: 11.1 }, { x: 65, w: 9.2 }];
/** Names go on the widest boards only: 1, 2 and 4. */
const SPREAD = [[0], [0, 1], [0, 1, 3]];

/** Characters across the longest line: a name of several words may take two lines. */
const across = (name: string) => { const w = name.split(/\s+/); return Math.max(...w.map((x) => x.length), w.length > 1 ? Math.ceil(name.length / 2) : 0, 1); };

export function AdBoards({ names }: { names: BoardName[] }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const url = paintingUrl('fb-ad-boards');
  // No band without the painting: an empty band would be a blank strip.
  if (!names.length || !url || failed) return null;
  const placed = names.map((n, i) => ({ ...n, at: SPREAD[names.length - 1][i] }));
  return (
    <section className="adb">
      <div className="adb-crop" role="img" aria-label={`On the boards tonight: ${names.map((n) => n.name).join(', ')}`}>
        <div className="adb-art"><img className={`painting${loaded ? ' on' : ''}`} src={url} alt="" width={720} height={1280} decoding="async" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} ref={(i) => { if (i && i.complete && i.naturalWidth > 0) setLoaded(true); }} /></div>
        {PLATES.map((p, i) => {
          const n = placed.find((x) => x.at === i);
          return (
            <span key={i} className={`adb-plate${n?.own ? ' adb-own' : ''}`} style={{ '--x': `${p.x}%`, '--w': `${p.w}%`, '--fs': n ? `${((p.w * 1.8) / across(n.name)).toFixed(2)}cqw` : undefined } as CSSProperties}>
              {n && <b>{n.name}</b>}
            </span>
          );
        })}
      </div>
    </section>
  );
}
