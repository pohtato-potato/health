import { kitVars } from '../../../../football/look/colours';
import { habitLinkable } from '../../../../football/look/linkText';
import { NameLink } from '../NameLink';
import { CrestPlate } from '../Parts';

export interface RaceEntry { id: string; name: string; goals: number; club: string; habit: boolean; share: number;
  /** False when he has no page to open (a habit with no player row): his name is plain text. */
  linked?: boolean }

/** The race for top scorer: each player's bar in his club's colour, the leader first. */
export function Race({ rows }: { rows: RaceEntry[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="b12-aw-sec" aria-label="The race for top scorer">
      <h3 className="b12-aw-h">The race for top scorer</h3>
      <ol className="b12-aw-race">
        {rows.map((r) => (
          <li key={r.id} style={kitVars(r.club)}>
            <CrestPlate id={r.club} size={30} />
            <div>
              {r.linked === false || (r.habit && !habitLinkable(r.id)) ? <b>{r.name}</b> : <NameLink kind={r.habit ? 'habit' : 'person'} id={r.id}>{r.name}</NameLink>}
              <i><u style={{ width: `${Math.max(14, Math.round(r.share * 100))}%` }}><b>{r.goals}<span className="b12-sr"> {r.goals === 1 ? 'goal' : 'goals'}</span></b></u></i>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
