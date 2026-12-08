import { BAND_COLOUR, kitVars, ratingBand } from '../../../../football/look/colours';
import { nameFit, splitName } from '../../../../football/look/people';
import type { Position } from '../../../../football/world/types';
import { NameLink } from '../NameLink';
import { BandKey, CrestPlate, NameSlab } from '../Parts';
import { Portrait } from '../Portrait';
import type { PersonData } from './types';

const POSITION: Record<Position, string> = { GK: 'Goalkeeper', DF: 'Defender', MF: 'Midfielder', FW: 'Forward' };

/** Portrait on top, his name on the solid slab in his club's colour, then the rating, position and number. */
export function Hero({ data }: { data: PersonData }) {
  const { person, club, age, country, isManager, number, stints } = data;
  const kitId = club?.id ?? person.clubs.at(-1)?.clubId ?? '';
  const { first, last } = person.habitId ? { first: undefined, last: person.name } : splitName(person.name);
  const where = person.retired !== null ? `Retired in season ${person.retired}` : club?.name ?? 'No club';
  const rest = [`${person.approxAge ? 'about ' : ''}${age}`, country].filter(Boolean).join(' · ');
  // The club's name is a link to its page, except for a retired person, who is no longer there.
  const place = club && person.retired === null ? <NameLink kind="club" id={club.id}>{club.name}</NameLink> : where;
  const current = stints.find((s) => s.to === undefined && s.clubId === person.clubId);
  const role = isManager ? 'Manager' : person.position ? POSITION[person.position] : 'Player';
  const sub = isManager ? (current ? `In charge ${current.label}` : 'No club') : [person.position, number !== undefined ? `shirt ${number}` : undefined].filter(Boolean).join(' · ');
  return (
    <div className="b12-pp-top">
      <div className="b12-pp-hero" style={kitVars(kitId)}>
        <Portrait name={person.name} club={kitId} manager={isManager} num={number} className="b12-pp-portrait" />
        <h2 className="b12-sr">{person.name}</h2>
        <div className="b12-pp-name" data-fit={nameFit(last)}>
          <NameSlab id={kitId} first={first} last={last} hideName>
            {club && <CrestPlate id={club.id} size={30} />}
            <span className="b12-slab-line">{place}{rest ? ` · ${rest}` : ''}</span>
          </NameSlab>
        </div>
      </div>
      <div className="b12-pp-badges">
        <div className="b12-pp-rate" role="group" aria-label={`Rating ${person.rating} out of 100`} style={{ '--band': BAND_COLOUR[ratingBand(person.rating)] } as React.CSSProperties}>
          <b>{person.rating}</b>
          <span>out of 100</span>
        </div>
        <div className="b12-pp-role">
          <b>{role}</b>
          {sub && <span>{sub}</span>}
        </div>
      </div>
      <BandKey kind="rating" />
    </div>
  );
}
