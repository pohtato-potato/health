import { Painting } from '../../ui/Painting';
import type { Pieces } from '../../walk/keepsake';
import { personArt } from '../../walk/personArt';
import type { Traveller } from '../../walk/people';

const COLS = 6;

/** The sealed picture, then the people met on the road (newest first, as given). */
export function OnTheRoad({ met, pieces, artId = 'walk-keepsake' }: { met: readonly Traveller[]; pieces: Pieces; artId?: string }) {
  const anyOpen = pieces.whole || pieces.open.size > 0;
  const rows = Math.max(1, Math.ceil(pieces.total / COLS));
  return (
    <section className="walk-road" aria-label="On the road">
      {anyOpen ? (
        <div className="walk-mural">
          <Painting id={artId} className="fill" alt="The picture you have been opening" />
          {!pieces.whole && (
            <div className="veil" style={{ gridTemplateRows: `repeat(${rows}, 1fr)` }} aria-hidden="true">
              {Array.from({ length: pieces.total }, (_, i) => (
                <i key={i} className={pieces.open.has(i) ? 'open' : undefined} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="sealed">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <b>Sealed</b>
          <span>{pieces.total === 0 ? 'Set a reveal day to start it' : 'Opens as you log days'}</span>
        </div>
      )}
      {met.length > 0 ? (
        <div className="walk-people">
          {met.map((t) => (
            <div className="rp" key={t.name}>
              <Painting id={personArt(t)} />
              <div className="rpi">
                <b>{t.name}</b>
                <span>{t.line}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="k-q walk-road-none">No one yet. Someone joins every few days on the road.</p>
      )}
    </section>
  );
}
