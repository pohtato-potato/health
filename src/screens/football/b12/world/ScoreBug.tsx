import { kitVars } from '../../../../football/look/colours';
import type { Tile } from '../../../../football/look/worldTiles';
import { CrestPlate } from '../Parts';
import { nameOf, shortOf } from './Bits';

/** The score bug on the press-room painting: both crests, short names, the score and FT, on one line. */
export function ScoreBug({ tile }: { tile: Pick<Tile, 'home' | 'away' | 'score'> }) {
  const [h, a] = tile.score;
  return (
    <div className="b12-bug" role="img" aria-label={`${nameOf(tile.home)} ${h}, ${nameOf(tile.away)} ${a}, full time`}>
      <span className="b12-bug-h" style={kitVars(tile.home)}><CrestPlate id={tile.home} size={30} /><b>{shortOf(tile.home)}</b></span>
      <b className="b12-bug-s">{h} – {a}</b>
      <span className="b12-bug-a" style={kitVars(tile.away)}><b>{shortOf(tile.away)}</b><CrestPlate id={tile.away} size={30} /></span>
      <em className="b12-bug-ft">FT</em>
    </div>
  );
}
