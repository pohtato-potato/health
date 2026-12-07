import { kitOf, kitVars } from '../../../../football/look/colours';
import type { MovedGroup, NextMatch } from '../../../../football/look/worldFront';
import { NameLink } from '../NameLink';
import { CrestPlate } from '../Parts';
import { Heading } from './Bits';

/** Who moved: the clubs whose place changed on the last matchday, by division. */
export function Moved({ groups }: { groups: MovedGroup[] }) {
  if (!groups.length) return null;
  return (
    <section aria-labelledby="b12-moved-h" className="b12-sec">
      <Heading id="b12-moved-h">Who moved</Heading>
      {groups.map((g) => (
        <div key={g.tier} className="b12-moved-g">
          <h3 className="b12-h3">{g.name}</h3>
          <ul className="b12-list">
            {g.rows.map((r) => (
              <li key={r.id} className="b12-mvr" style={kitVars(r.id)}>
                <CrestPlate id={r.id} size={30} />
                <NameLink kind="club" id={r.id}>{r.name}</NameLink>
                <em className={r.up ? 'b12-up' : 'b12-dn'}>
                  <span className="b12-vh">{r.up ? 'Up, ' : 'Down, '}</span>
                  <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d={r.up ? 'M5 1 9 8H1Z' : 'M5 9 1 2h8Z'} fill="currentColor" /></svg>
                  {r.words}
                </em>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** Brabo's next match as a split banner: the two clubs' colours at the edges, the fixture on a solid plate between. */
export function NextCard({ next }: { next: NextMatch }) {
  const style = { '--a': kitOf(next.home).k, '--b': kitOf(next.away).k } as React.CSSProperties;
  return (
    <section aria-labelledby="b12-next-h" className="b12-sec">
      <Heading id="b12-next-h">Brabo&rsquo;s next match</Heading>
      <div className="b12-vs" style={style}>
        <CrestPlate id={next.home} size={46} />
        <div>
          <b className="b12-vs-t"><NameLink kind="club" id={next.home}>{next.names[0]}</NameLink><i>v</i><NameLink kind="club" id={next.away}>{next.names[1]}</NameLink></b>
          <span>{next.line}</span>
        </div>
        <CrestPlate id={next.away} size={46} />
      </div>
    </section>
  );
}
