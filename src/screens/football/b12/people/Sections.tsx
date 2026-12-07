import { BAND_COLOUR, kitVars } from '../../../../football/look/colours';
import { fmtDM } from '../../../../football/look/people';
import { joinScores } from '../../../../football/look/score';
import type { TimelineItem } from '../../../../football/look/people';
import type { Position } from '../../../../football/world/types';
import { NameLink } from '../NameLink';
import { BandKey, CrestPlate } from '../Parts';
import { Pitch } from '../Pitch';
import type { PersonData } from './types';

const ordinal = (n: number) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
};

const kitOfPerson = (data: PersonData) => data.club?.id ?? data.person.clubs.at(-1)?.clubId ?? '';

/** Four tiles of one size, in two rows of two so that a figure and its word never squeeze. */
export function StatTiles({ data }: { data: PersonData }) {
  return (
    <section className="b12-pp-sec" aria-label="This season" style={kitVars(kitOfPerson(data))}>
      <div className="b12-pp-tiles">
        {data.tiles.map((t) => <div key={t.label} className="b12-pp-tile"><b>{t.value}</b><span>{t.label}</span></div>)}
      </div>
      {data.wait && <p className="b12-pp-note">{data.wait}</p>}
    </section>
  );
}

/** The last five marks, however many there are, each on its band's colour with the number in it. */
export function FormStrip({ data }: { data: PersonData }) {
  return (
    <section className="b12-pp-sec" aria-label="Form">
      <h3 className="b12-pp-h">Last five matches</h3>
      {data.form.length === 0 ? <p className="b12-pp-note">No matches yet.</p> : <>
        <div className="b12-pp-form">
          {data.form.map((t, i) => (
            <div key={i} className={`b12-pp-mark b12-pp-${t.band}`} role="img" aria-label={`Mark ${t.text} out of 10`}><b>{t.text}</b></div>
          ))}
        </div>
        <BandKey kind="mark" />
      </>}
    </section>
  );
}

const ZONE_WORDS: Record<Position, string> = { GK: 'Goalkeeper', DF: 'Defence', MF: 'Midfield', FW: 'Attack' };

/** A small pitch with his position's band lit, and the position in words beside it. */
export function Where({ data }: { data: PersonData }) {
  const { person } = data;
  if (!person.position) return null;
  return (
    <section className="b12-pp-sec b12-pp-where" aria-label="Where he plays">
      <div>
        <h3 className="b12-pp-h">Where he plays</h3>
        <p className="b12-pp-say">{ZONE_WORDS[person.position]}</p>
      </div>
      <div className="b12-pp-mini"><Pitch club={kitOfPerson(data)} zone={person.position} /></div>
    </section>
  );
}

/** His clubs as bars in their colours, the longest stay widest; the storymaster's earlier clubs under them. */
export function ClubBars({ data }: { data: PersonData }) {
  const { stints, past } = data;
  return (
    <section className="b12-pp-sec" aria-label="Clubs">
      <h3 className="b12-pp-h">Clubs</h3>
      {stints.length === 0 && past.length === 0 && <p className="b12-pp-note">No clubs on record.</p>}
      <div className="b12-pp-bars">
        {stints.map((s) => (
          <div key={`${s.clubId}:${s.from}`} className="b12-pp-bar" style={{ ...kitVars(s.clubId), width: `${Math.round(58 + 42 * s.share)}%` }}>
            <CrestPlate id={s.clubId} size={30} />
            <div><NameLink kind="club" id={s.clubId}>{s.name}</NameLink><span>{s.label}</span></div>
          </div>
        ))}
      </div>
      {past.length > 0 && <>
        <h3 className="b12-pp-h b12-pp-h2">Before that</h3>
        <div className="b12-pp-bars">
          {past.map((p, i) => (
            <div key={`${p.name}:${i}`} className="b12-pp-bar" style={{ ...kitVars(p.id ?? ''), width: '100%' }}>
              {p.id && <CrestPlate id={p.id} size={30} />}
              <div>{p.id ? <NameLink kind="club" id={p.id}>{p.name}</NameLink> : <b>{p.name}</b>}{p.years && <span>{p.years}</span>}</div>
            </div>
          ))}
        </div>
      </>}
    </section>
  );
}

/** Each season's goals and rating, kept from before. */
export function SeasonRecord({ data }: { data: PersonData }) {
  const { seasons } = data;
  return (
    <section className="b12-pp-sec" aria-label="Season record">
      <h3 className="b12-pp-h">Season record</h3>
      {seasons.length === 0 && <p className="b12-pp-note">No seasons on record.</p>}
      {seasons.map(({ id, goals, rating }) => (
        <div key={id} className="b12-pp-row">
          <b>Season {id}</b>
          <span>{[goals === undefined ? undefined : `${goals} ${goals === 1 ? 'goal' : 'goals'}`, rating === undefined ? undefined : `Rating ${rating}/100`].filter(Boolean).join(' · ') || 'Statistics unavailable'}</span>
        </div>
      ))}
    </section>
  );
}

/** A manager's club place and his league record since he took over: four tiles of one size. */
export function ManagerStats({ data }: { data: PersonData }) {
  const m = data.manager!;
  if (!m.club || !m.record) return <section className="b12-pp-sec" aria-label="Record"><p className="b12-pp-note">No club at the moment, so no record.</p></section>;
  const r = m.record;
  const tiles: { value: string; label: string; cls: string }[] = [
    { value: m.place ? ordinal(m.place.n) : '–', label: m.place?.division ?? 'place', cls: 'b12-pp-t-place' },
    { value: String(r.w), label: 'won', cls: 'b12-pp-t-w' },
    { value: String(r.d), label: 'drawn', cls: 'b12-pp-t-d' },
    { value: String(r.l), label: 'lost', cls: 'b12-pp-t-l' },
  ];
  return (
    <section className="b12-pp-sec" aria-label="Record" style={kitVars(m.club.id)}>
      <h3 className="b12-pp-h">League record since {fmtDM(r.since, Number(data.today.slice(0, 4)))}</h3>
      <div className="b12-pp-tiles">
        {tiles.map((t) => <div key={t.label} className={`b12-pp-tile ${t.cls}`}><b>{t.value}</b><span>{t.label}</span></div>)}
      </div>
      {r.kept && <p className="b12-pp-note">Older results are no longer kept, so the count starts here.</p>}
    </section>
  );
}

const KIND_WORDS: Record<TimelineItem['kind'], string> = { gold: 'An award', win: 'A win', event: 'An event' };
/** The key's swatches, one per kind that is shown. */
const KEY: { kind: TimelineItem['kind']; colour: string; words: string }[] = [
  { kind: 'gold', colour: BAND_COLOUR.ok, words: 'an award' },
  { kind: 'win', colour: BAND_COLOUR.gr, words: 'a win or a giant-killing' },
  { kind: 'event', colour: '#7fb8ef', words: 'an event' },
];

/** What the world recorded at his club in his time, with its key. */
export function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <section className="b12-pp-sec" aria-label="His time at the club">
      <h3 className="b12-pp-h">What happened in his time</h3>
      <ol className="b12-pp-tl">
        {items.map((i) => (
          <li key={i.id} className={`b12-pp-tl-${i.kind}`}>
            <span>{fmtDM(i.date)}<i className="b12-sr"> · {KIND_WORDS[i.kind]}</i></span>
            <b>{joinScores(i.text)}</b>
          </li>
        ))}
      </ol>
      <div className="b12-key" role="list">
        {KEY.filter((k) => items.some((i) => i.kind === k.kind)).map((k) => (
          <span key={k.kind} role="listitem"><i className="b12-swatch" style={{ background: k.colour }} />{k.words}</span>
        ))}
      </div>
    </section>
  );
}

/** A made-up line from the manager about Brabo or a match. */
export function QuoteCard({ manager, club, text }: { manager: string; club: string; text: string }) {
  return (
    <section className="b12-pp-sec" aria-label="In his words">
      <blockquote className="b12-pp-q" style={kitVars(club)}>
        <p>“{joinScores(text)}”</p>
        <footer>{manager}</footer>
      </blockquote>
    </section>
  );
}

/** Brabo's own player: his page in your squad. */
export function HabitLink({ id }: { id: string }) {
  return <p className="b12-pp-note"><NameLink kind="habit" id={id}>His page in your squad</NameLink></p>;
}
