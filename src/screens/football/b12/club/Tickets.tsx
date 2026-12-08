import { fmtDayMonth } from '../../../../domain/format';
import { kitVars } from '../../../../football/look/colours';
import type { DeskCard, DeskPerson, Ticket } from '../../../../football/look/scouts';
import { NameLink } from '../NameLink';
import { CrestPlate, Shirt } from '../Parts';

/** Five stars, filled to `n`: never the only cue, the words sit beside them. */
export function Stars({ n }: { n: number }) {
  return (
    <span className="b12-stars" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 20 20" width="16" height="16"><path d="M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.8L10 14.8l-5.1 2.8 1.1-5.8-4.3-4 5.8-.7z" fill={i < n ? '#f2c46d' : 'rgba(255,255,255,.25)'} /></svg>
      ))}
    </span>
  );
}

/** A scout as a travel ticket: the watched club's crest and colours on the stub, the route from Antwerp, progress in words and a bar. */
export function ScoutTicket({ t, children }: { t: Ticket; children?: React.ReactNode }) {
  const pct = t.size > 0 ? Math.min(100, Math.round((t.filled / t.size) * 100)) : 0;
  return (
    <article className="b12-tkt" style={kitVars(t.kit)} aria-labelledby={`scout-${t.id}`}>
      <div className="b12-tkt-l">
        <CrestPlate id={t.crest ?? 'brabo'} size={58} />
        <b>{t.short ?? 'Brabo'}</b>
      </div>
      <div className="b12-tkt-r">
        <h2 className="b12-tkt-who" id={`scout-${t.id}`}>{t.who}</h2>
        <p className="b12-tkt-for">Watching <b>{t.name}</b></p>
        <div className="b12-tkt-route" aria-label={`From ${t.from} to ${t.to}`}><span>{t.from}</span><i aria-hidden="true" /><span>{t.to}</span></div>
        <div className="b12-prog">
          <i role="progressbar" aria-label={`${t.who}'s trip`} aria-valuemin={0} aria-valuemax={t.size} aria-valuenow={t.filled}><u style={{ width: `${pct}%` }} /></i>
          <em>{t.filled} of {t.size}</em>
        </div>
        {t.back && <p className="b12-tkt-back">{t.back}</p>}
        {children}
      </div>
    </article>
  );
}

function Person({ p }: { p: DeskPerson }) {
  const line = [p.position, p.clubName ?? 'Unattached prospect', p.rating !== undefined ? `Rated ${p.rating}` : undefined].filter(Boolean).join(' · ');
  return (
    <li className="b12-dp" style={kitVars(p.clubId ?? '')}>
      <Shirt id={p.clubId ?? ''} size={36} />
      <div>
        <b>{p.link ? <NameLink kind="person" id={p.id}>{p.name}</NameLink> : p.name}</b>
        <span>{line}</span>
        {p.stars !== undefined && <span className="b12-dp-st">{p.stars} of 5 stars <Stars n={p.stars} /></span>}
      </div>
    </li>
  );
}

/** What the scouts brought back, as a card each: who or what they found, in words. */
export function DeskCards({ cards }: { cards: DeskCard[] }) {
  return (
    <section className="b12-dk-sec" aria-labelledby="b12-desk-h">
      <h2 className="b12-dk-h" id="b12-desk-h">On your desk</h2>
      {cards.length === 0 ? <p className="b12-dk-q">Your scouts have not found anything yet.</p> : (
        <ul className="b12-dk-list">
          {cards.map((c) => (
            <li key={c.key} className="b12-dc" style={kitVars(c.kit)}>
              <header>
                <CrestPlate id={c.crest ?? 'brabo'} size={30} />
                <span>{c.where}</span>
                <time dateTime={c.day}>{fmtDayMonth(c.day)}</time>
              </header>
              {c.facts && <p>{c.facts}</p>}
              {c.people.length > 0 && <ul className="b12-dp-list">{c.people.map((p) => <Person key={p.id} p={p} />)}</ul>}
              {c.more > 0 && <p className="b12-dp-more">{c.crest ? <NameLink kind="club" id={c.crest}>and {c.more} more</NameLink> : <>and {c.more} more</>}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
