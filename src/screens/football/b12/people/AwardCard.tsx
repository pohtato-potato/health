import { kitVars } from '../../../../football/look/colours';
import { habitLinkable } from '../../../../football/look/linkText';
import { nameFit, splitName } from '../../../../football/look/people';
import { joinScores } from '../../../../football/look/score';
import { unitWords, type AwardCardModel, type Winner } from '../../../../football/look/awards';
import { OWN } from '../../../../football/store/season';
import { NameLink } from '../NameLink';
import { CrestPlate, Shirt } from '../Parts';
import { Portrait } from '../Portrait';

/** What the page knows about the people on its cards. */
export interface AwardPeople {
  /** The club of each person on a ranked row, and of each habit player who has left Brabo (by his habit id). */
  clubOf: Record<string, string | null>;
  /** Everyone a fill's winner might be, by name. */
  byName: { id: string; name: string }[];
  /** The habit players who have a page. When it is not given, any habit id but an academy place opens one. */
  habits?: ReadonlySet<string>;
  /** A club's display name, by id. */
  clubName: (id: string) => string;
}

interface Placed { winner: Winner; id?: string; club: string; habit: boolean }

/** The one id behind a name from a fill: only when exactly one person has it. */
export function placeWinner(w: Winner, people: AwardPeople, byName: (name: string) => string | undefined): Placed {
  const id = w.id ?? byName(w.name);
  // Someone the page cannot find has no page to open: he shows by name only. So does a habit with no player row, or an academy place.
  const known = !!id && (w.habit ? habitLinkable(id, people.habits) : Object.hasOwn(people.clubOf, id));
  // A habit player who has left wears his new club, not Brabo's.
  const away = w.habit && id ? people.clubOf[id] : undefined;
  const club = w.habit ? (away && away !== OWN && away !== 'brabo' ? away : OWN) : known && id ? people.clubOf[id] ?? '' : '';
  return { winner: w, id: known ? id : undefined, club, habit: w.habit };
}

const PLACE = ['', '', 'Second', 'Third'];

function WinnerName({ placed }: { placed: Placed }) {
  const { first, last } = placed.habit ? { first: undefined, last: placed.winner.name } : splitName(placed.winner.name);
  const inner = <>{first && <span className="b12-aw-first">{first}</span>}{first && ' '}<span className="b12-aw-last">{last}</span></>;
  if (!placed.id) return <div className="b12-aw-who">{inner}</div>;
  return <NameLink kind={placed.habit ? 'habit' : 'person'} id={placed.id} className="b12-aw-who">{inner}</NameLink>;
}

function Value({ card, w }: { card: AwardCardModel; w: Winner }) {
  if (card.kind === 'goal' || w.value === undefined) return null;
  return <>{unitWords(card.kind, w.value)}</>;
}

/** A gold-banded card: the title, then the winner on his club's colour, with second and third under him. */
export function AwardCard({ card, people, byName, division }: { card: AwardCardModel; people: AwardPeople; byName: (name: string) => string | undefined; division?: string }) {
  const title = division ? `${card.title} · ${division}` : card.title;
  if (card.open || !card.winner) {
    return (
      <article className="b12-aw b12-aw-open" aria-label={`${title}: not given yet`}>
        <b className="b12-aw-t">{title}</b>
        <p className="b12-aw-empty">Not given yet</p>
      </article>
    );
  }
  const placed = placeWinner(card.winner, people, byName);
  return (
    <article className="b12-aw" style={kitVars(placed.club)} aria-label={title}>
      <b className="b12-aw-t">{title}</b>
      <div className="b12-aw-b">
        {placed.habit
          ? <div className="b12-aw-face"><Shirt id={placed.club} size={96} /></div>
          : <Portrait name={card.winner.name} club={placed.club} className="b12-aw-face" />}
        <div className="b12-aw-n" data-fit={nameFit(placed.habit ? card.winner.name : splitName(card.winner.name).last)}>
          <WinnerName placed={placed} />
          <div className="b12-aw-club">
            {placed.club && <CrestPlate id={placed.club} size={30} />}
            <span className="b12-aw-club-n">{placed.club ? people.clubName(placed.club) : placed.habit ? 'Brabo United' : ''}</span>
          </div>
        </div>
      </div>
      {(card.why || card.winner.value !== undefined) && (
        <p className="b12-aw-v">{card.why ? joinScores(card.why) : <Value card={card} w={card.winner} />}</p>
      )}
      {card.runnersUp.length > 0 && (
        <ol className="b12-aw-ru" start={2}>
          {card.runnersUp.map((r, i) => {
            const p = placeWinner(r, people, byName);
            return (
              <li key={`${r.id ?? r.name}:${i}`} style={kitVars(p.club)}>
                {p.club ? <CrestPlate id={p.club} size={30} /> : <span className="b12-aw-nocrest" />}
                <div>
                  {p.id ? <NameLink kind={p.habit ? 'habit' : 'person'} id={p.id}>{r.name}</NameLink> : <b>{r.name}</b>}
                  <span>{PLACE[i + 2]}{r.value !== undefined && card.kind !== 'goal' ? ` · ${unitWords(card.kind, r.value)}` : ''}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
}
