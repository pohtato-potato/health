import type { ReactNode } from 'react';
import { clubById } from '../../../../football/data/load';
import { kitVars } from '../../../../football/look/colours';
import { linkText } from '../../../../football/look/linkText';
import { joinScores } from '../../../../football/look/score';
import { clubsOf } from '../../../../football/look/worldFront';
import type { PrintedItem, PrintedWho } from '../../../../football/world/desk';
import { CrestPlate } from '../Parts';

/** Small pieces the three World pages share. */

export function nameOf(id: string): string {
  try { return clubById(id).name; } catch { return id; }
}

/** The club's short name for tight places (a score bug), up to a few letters; any id at all gives something. */
export function shortOf(id: string): string {
  try { return clubById(id).short || nameOf(id).slice(0, 3).toUpperCase(); } catch { return id.slice(0, 3).toUpperCase(); }
}

/** A story's own line, with the names it holds that have pages turned into links. */
export function Words({ text, who }: { text: string; who?: PrintedWho[] }): ReactNode {
  const joined = joinScores(text);
  return <>{who?.length ? linkText(joined, who) : joined}</>;
}

/** A story as a horizontal card on its club's colour: the crest plate left, the line right, text in the colour made for it. */
export function StoryCard({ item }: { item: PrintedItem }) {
  const club = clubsOf(item)[0];
  return (
    <li className="b12-card" style={kitVars(club ?? '')}>
      {club && <CrestPlate id={club} size={46} />}
      <p><Words text={item.text} who={item.who} /></p>
    </li>
  );
}

/** A heading in the figure face. */
export const Heading = ({ children, id }: { children: ReactNode; id?: string }) => <h2 className="b12-h" id={id}>{children}</h2>;
