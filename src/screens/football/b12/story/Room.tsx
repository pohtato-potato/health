import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { fmtDayShort } from '../../../../domain/format';
import { WORLD_CLUBS } from '../../../../football/data/world';
import { linkText, type LinkSubject } from '../../../../football/look/linkText';
import { arrivedIds, markArrived, shirtFor, speakerKey } from '../../../../football/look/room';
import type { ChatLine, Speaker } from '../../../../football/story4/types';
import { Painting } from '../../../../ui/Painting';
import { NameLink } from '../NameLink';
import { ARRIVE_STEP_MS, CrestPlate, Shirt } from '../Parts';

/** "Mira (head scout)", "Squats (Mechelen)", "Pep (loan)". */
export function speakerTag(s: Speaker): string {
  if (s.role === 'former') return s.club ? `${s.name} (${s.club})` : `${s.name} (former player)`;
  if (s.role === 'mentor') return `${s.name} (loan)`;
  if (s.role === 'staff') return s.club ? `${s.name} (${s.club})` : s.name;
  if (s.role === 'signing') return `${s.name} (signing)`;
  if (s.role === 'captain') return `${s.name} (captain)`;
  return s.name;
}

const CLUBS: LinkSubject[] = [...WORLD_CLUBS.map((c) => ({ kind: 'club' as const, id: c.id, name: c.name })), { kind: 'club', id: 'bra', name: 'Brabo United' }];
const HABIT_ROLES: Speaker['role'][] = ['habit', 'captain', 'signing', 'real'];

/** A line links only its own speaker (when he is on the habit roster, so his page exists) and club names that match exactly. */
const clubsIn = (text: string) => CLUBS.filter((c) => text.includes(c.name));
const speakerPage = (s: Speaker, numbers: ReadonlyMap<string, number | undefined>): string | undefined => (s.ref !== undefined && HABIT_ROLES.includes(s.role) && numbers.has(s.ref) ? s.ref : undefined);
function words(text: string, s: Speaker, numbers: ReadonlyMap<string, number | undefined>): ReactNode {
  const page = speakerPage(s, numbers);
  return linkText(text, [...clubsIn(text), ...(page ? [{ kind: 'habit' as const, id: page, name: s.name }] : [])]);
}
function tagOf(s: Speaker, numbers: ReadonlyMap<string, number | undefined>): ReactNode {
  const tag = speakerTag(s), page = speakerPage(s, numbers);
  if (!tag.startsWith(s.name)) return tag;
  const rest = tag.slice(s.name.length);
  return <>{page ? <NameLink kind="habit" id={page}>{s.name}</NameLink> : s.name}{rest ? linkText(rest, clubsIn(rest)) : null}</>;
}

/** The speaker's shirt at the edge, in his colour with his number; the Brabo crest for staff. */
function Edge({ s, colour, numbers }: { s: Speaker; colour: string; numbers: ReadonlyMap<string, number | undefined> }) {
  const wears = shirtFor(s, numbers);
  return wears.kind === 'crest' ? <CrestPlate id="brabo" size={46} /> : <Shirt id="brabo" colour={colour} num={wears.num} size={52} />;
}

/**
 * The painting fills the stage and the newest day's lines come in as plates from alternating sides, once. A line that has
 * come in before (a refresh) is simply there. The painting covers whatever height the lines make: never stretched, no gap.
 */
export function RoomStage({ date, lines, numbers, arrived, colours }: {
  date?: string; lines: ChatLine[]; numbers: ReadonlyMap<string, number | undefined>; arrived?: ReadonlySet<string>; colours: ReadonlyMap<string, string>;
}) {
  const [fresh] = useState(() => { const seen = arrived ?? arrivedIds(); return new Set(lines.filter((l) => !seen.has(l.id)).map((l) => l.id)); });
  const key = lines.map((l) => l.id).join('|');
  useEffect(() => { if (key) markArrived(key.split('|')); }, [key]);
  let step = 0;
  return (
    <section className="b12-rm" aria-label={date ? `The dressing room, ${fmtDayShort(date)}` : 'The dressing room'}>
      <Painting id="fb-room-dressing" alt="" className="b12-rm-img" />
      {date && <p className="b12-rm-day">{fmtDayShort(date)}</p>}
      {lines.length === 0
        ? <p className="b12-rm-quiet">Quiet in the dressing room.</p>
        : (
          <ul className="b12-rm-lines">
            {lines.map((l, i) => {
              const colour = colours.get(speakerKey(l.speaker)) ?? '#7fb8ef';
              const comes = fresh.has(l.id);
              const style = { '--c': colour, ...(comes ? { animationDelay: `${Math.min(step++, 8) * ARRIVE_STEP_MS}ms` } : {}) } as CSSProperties;
              return (
                <li key={l.id} className={`b12-rm-m ${i % 2 ? 'b12-rm-r' : 'b12-rm-l'}${comes ? ' b12-rise' : ''}`} style={style}>
                  <Edge s={l.speaker} colour={colour} numbers={numbers} />
                  <div className="b12-rm-plate">
                    <b className="b12-rm-name">{tagOf(l.speaker, numbers)}</b>
                    <span>{words(l.text, l.speaker, numbers)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}

export { words as roomWords, tagOf as roomTag };
