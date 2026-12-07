import { seasonName } from '../../../../football/pyramid/redraw';
import { NameLink } from '../NameLink';
import { Shirt } from '../Parts';
import type { BoardLine, Plaque } from '../../../../football/look/honours';

/** The honours board: gold lettering on a painted wooden board, one honour a line, newest first. */
export function WoodBoard({ lines }: { lines: BoardLine[] }) {
  return (
    <section className="b12-wood" aria-labelledby="b12-wood-h">
      <h2 className="b12-wood-h" id="b12-wood-h">Honours</h2>
      {lines.length ? (
        <ul className="b12-wood-l">
          {lines.map((l) => <li key={l.id}><span>{seasonName(l.season)}</span><b>{l.text}</b></li>)}
        </ul>
      ) : <p className="b12-wood-none">The first line is still to be written.</p>}
    </section>
  );
}

/** A legend as a plaque: his shirt in Brabo colours, his name, the reason and the day. No painting. */
export function Plaques({ plaques }: { plaques: Plaque[] }) {
  if (!plaques.length) return null;
  return (
    <section className="b12-hb-sec" aria-labelledby="b12-legends-h">
      <h2 className="b12-hb-h" id="b12-legends-h">Legends</h2>
      <ul className="b12-hb-list">
        {plaques.map((p) => (
          <li key={p.id} className="b12-plq">
            <Shirt id="brabo" num={p.num} size={64} />
            <div>
              <b>{p.known ? <NameLink kind="habit" id={p.id}>{p.name}</NameLink> : p.name}</b>
              <span>{p.reason}</span>
              <small>{p.date}</small>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
