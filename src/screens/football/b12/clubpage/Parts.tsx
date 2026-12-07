import { BAND_COLOUR, kitVars, markBand, ratingBand } from '../../../../football/look/colours';
import type { Line } from '../../../../football/look/clubPageLook';
import { splitName } from '../../../../football/look/people';
import { hrefFor } from '../../../../football/look/linkText';
import { joinScores } from '../../../../football/look/score';
import { lineup } from '../../../../football/look/lineup';
import type { Result } from '../../../../football/types';
import type { Person, Position } from '../../../../football/world/types';
import { NameLink, openOnClick } from '../NameLink';
import { BandKey, CrestPlate, ResultChip, Shirt } from '../Parts';
import { Pitch } from '../Pitch';
import { Portrait } from '../Portrait';

/** The parts of a club's page (board 12): the bar, the manager, the eleven, the star, the spotlight, the squad by line. */

/** A person with what the page shows of him. `of` is the scale of `rating`: 100 for the world, 20 for a Brabo habit player. */
export interface Member { p: Person; num?: number; age: number; rating: number; of: 20 | 100 }

const POS: Record<Position, string> = { GK: 'Goalkeeper', DF: 'Defender', MF: 'Midfielder', FW: 'Forward' };
const goalsWord = (n: number) => `${n} ${n === 1 ? 'goal' : 'goals'}`;

/** A rating on its scale: coloured by band out of 100; plain, with its scale in words, out of 20. */
export function RatingTag({ m, className }: { m: Member; className?: string }) {
  const style = m.of === 100 ? { background: BAND_COLOUR[ratingBand(m.rating)] } : undefined;
  return <em className={`b12-cp-r${m.of === 20 ? ' b12-cp-r20' : ''}${className ? ` ${className}` : ''}`} style={style} aria-label={`Rating ${m.rating} out of ${m.of}`}>{m.rating}{m.of === 20 && <i>/20</i>}</em>;
}

/** The club's colours as a bar: crest, name, division and place, and the last three results. */
export function ClubBar({ id, name, line, last }: { id: string; name: string; line: string; last: Result[] }) {
  return (
    <header className="b12-cp-bar" style={kitVars(id)}>
      <CrestPlate id={id} size={46} />
      <div className="b12-cp-who"><h2>{name}</h2><span>{line}</span></div>
      {last.length > 0 && (
        <div className="b12-cp-last" role="group" aria-label="Last three results">
          <span>Last three</span>{last.map((r, i) => <ResultChip key={i} r={r} />)}
        </div>
      )}
    </header>
  );
}

export interface PastManager { id: string; name: string; from: string; to?: string; /** His years in words, already formatted ('until 9 Dec', '3 Mar to 9 Dec'). */ label?: string }

/** The manager on a slab in the club's colours: portrait, name, days in the job, his line; vacant says so. */
export function ManagerNotes({ club, manager, tenure, quote, past }: {
  club: string; manager?: { id: string; name: string }; tenure?: string; quote?: string; past: PastManager[];
}) {
  return (
    <section className="b12-cp-sec" aria-label="Manager" style={kitVars(club)}>
      <div className="b12-cp-notes">
        {manager && <Portrait name={manager.name} club={club} manager className="b12-cp-np" />}
        <div className="b12-cp-nt">
          <h3 className="b12-cp-h">Manager</h3>
          {manager ? <b><NameLink kind="person" id={manager.id} club={club}>{manager.name}</NameLink></b> : <b>Vacant</b>}
          {tenure && <span>{tenure}</span>}
          {quote && <p>“{joinScores(quote)}”</p>}
        </div>
      </div>
      {past.length > 0 && (
        <div className="b12-cp-past">
          <h3 className="b12-cp-h">Past managers</h3>
          <ul className="b12-list">{past.map((p) => <li key={`${p.id}:${p.from}`}><NameLink kind="person" id={p.id} club={club}>{p.name}</NameLink> · {p.label ?? `${p.from} to ${p.to}`}</li>)}</ul>
        </div>
      )}
    </section>
  );
}

/** Their likely eleven on the pitch, the one to watch ringed in gold. */
export function Eleven({ club, xi, members, starId }: { club: string; xi: Person[]; members: Map<string, Member>; starId?: string }) {
  const placed = lineup(xi);
  const players = xi.map((p, i) => ({ id: p.id, x: placed[i].x, y: placed[i].y, num: members.get(p.id)?.num ?? 0, name: p.name, star: p.id === starId }));
  return (
    <section className="b12-cp-sec" aria-label="Their likely eleven">
      <h3 className="b12-cp-h">Their likely eleven</h3>
      <Pitch club={club} players={players} />
    </section>
  );
}

/** The one to watch, with his own card. */
export function StarCard({ club, m, ringed }: { club: string; m: Member; ringed: boolean }) {
  const { p } = m;
  return (
    <section className="b12-cp-sec" aria-label="The one to watch">
      <div className="b12-cp-star" style={kitVars(club)}>
        <Shirt id={club} num={m.num} size={44} />
        <div>
          <b><NameLink kind="person" id={p.id} club={club}>{p.name}</NameLink></b>
          <span>{[p.position, `rated ${m.rating} out of ${m.of}`, goalsWord(p.season.goals), 'the one to watch'].filter(Boolean).join(' · ')}</span>
        </div>
        <RatingTag m={m} />
      </div>
      {ringed && <div className="b12-key"><span><i className="b12-swatch b12-cp-ring" />gold ring: the one to watch</span></div>}
    </section>
  );
}

/** A former Brabo player, first: he plays for them now. */
export function Spotlight({ club, m }: { club: string; m: Member }) {
  const { p } = m;
  return (
    <section className="b12-cp-sec" aria-label="Former Brabo player">
      <div className="b12-cp-spot" style={kitVars(club)}>
        <Shirt id={club} num={m.num} size={64} />
        <div>
          <span>Former Brabo</span>
          <b><NameLink kind="person" id={p.id} club={club}>{p.name}</NameLink></b>
          <p>{[p.position, `rated ${m.rating} out of ${m.of}`, goalsWord(p.season.goals)].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
    </section>
  );
}

/** A player's card: the whole card opens his page. The name is his surname, the full name its label. */
function Card({ club, m }: { club: string; m: Member }) {
  const { p } = m;
  const { last } = splitName(p.name);
  const form = p.form.slice(-5);
  const label = `${p.name}, ${p.position ? POS[p.position] : 'player'}, rated ${m.rating} out of ${m.of}, ${p.approxAge ? 'about ' : ''}age ${m.age}, ${goalsWord(p.season.goals)}${p.habitId ? ', former Brabo player' : ''}`;
  return (
    <a className="b12-cp-card" href={hrefFor({ kind: 'person', id: p.id, club })} onClick={openOnClick} aria-label={label} title={p.name}>
      <Shirt id={club} num={m.num} size={40} />
      <b>{last}</b>
      <RatingTag m={m} />
      <span>{p.approxAge ? '~' : ''}{m.age} · {goalsWord(p.season.goals)}</span>
      {p.habitId && <span className="b12-cp-fm">Former Brabo</span>}
      {form.length > 0 && (
        <span className="b12-cp-dots" role="img" aria-label={`Form: ${p.form.join(', ')}`}>
          {form.map((mark, i) => <i key={i} title={`${mark}/10`} style={{ background: BAND_COLOUR[markBand(mark)] }} />)}
        </span>
      )}
    </a>
  );
}

/** The squad by line, three across. The key shows when any rating is out of 100. */
export function SquadLines({ club, lines, members }: { club: string; lines: Line[]; members: Map<string, Member> }) {
  const world = [...members.values()].some((m) => m.of === 100);
  const small = [...members.values()].some((m) => m.of === 20);
  return (
    <section className="b12-cp-sec" aria-label="Squad" style={kitVars(club)}>
      {lines.map((l) => (
        <div key={l.title} className="b12-cp-line">
          <h3 className="b12-cp-h">{l.title}</h3>
          <div className="b12-cp-row">{l.people.map((p) => members.get(p.id) && <Card key={p.id} club={club} m={members.get(p.id)!} />)}</div>
        </div>
      ))}
      {world && <BandKey kind="rating" />}
      {small && <p className="b12-cp-note">Ratings marked /20 are on the scale of your own squad.</p>}
    </section>
  );
}
