import { BAND_COLOUR, kitVars, ratingBand } from '../../../../football/look/colours';
import { nameFit, splitName } from '../../../../football/look/people';
import type { Position } from '../../../../football/world/types';
import { BandKey, CrestPlate, NameSlab } from '../Parts';
import { Portrait } from '../Portrait';
import type { PersonData } from './types';

const POSITION: Record<Position, string> = { GK: 'Goalkeeper', DF: 'Defender', MF: 'Midfielder', FW: 'Forward' };

/** Portrait on top, his name on the solid slab in his club's colour, then the rating, position and number. */
export function Hero({ data }: { data: PersonData }) {
  const { person, club, age, country, isManager, number, stints } = data;
  const kitId = club?.id ?? person.clubs.at(-1)?.clubId ?? '';
  const { first, last } = splitName(person.name);
  const where = person.retired !== null ? `Retired in season ${person.retired}` : club?.name ?? 'No club';
  const line = [where, `${person.approxAge ? 'about ' : ''}${age}`, country].filter(Boolean).join(' · ');
  const current = stints.find((s) => s.to === undefined && s.clubId === person.clubId);
  const role = isManager ? 'Manager' : person.position ? POSITION[person.position] : 'Player';
  const sub = isManager ? (current ? `In charge ${current.label}` : 'No club') : [person.position, number !== undefined ? `shirt ${number}` : undefined].filter(Boolean).join(' · ');
  return (
    <div className="b12-pp-top">
      <div className="b12-pp-hero" style={kitVars(kitId)}>
        <Portrait name={person.name} club={kitId} manager={isManager} num={number} className="b12-pp-portrait" />
        <h2 className="b12-sr">{person.name}</h2>
        <p className="b12-sr">{line}</p>
        <div className="b12-pp-name" data-fit={nameFit(last)} aria-hidden="true">
          <NameSlab id={kitId} first={first} last={last}>
            {club && <CrestPlate id={club.id} size={30} />}
            <span>{line}</span>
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
