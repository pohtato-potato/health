// A club's page (spec §5.5, board 10; desk spec §4 and w3-club, Fork 2): what the table tells you (name, division,
// place, founded, ground, form) is always open; everything else is fogged, hatched with "?", until met or scouted.
// Known % and its bar on top; the head-to-head, a short news feed and the wiki below.
import { stageIn } from '../../../football/pyramid/shape';
import { useLiveQuery } from 'dexie-react-hooks';
import { dayOfLogging, daysBetween } from '../../../domain/dates';
import { clubById, STYLES, tierName } from '../../../football/data/load';
import { groundFor, groundSvg } from '../../../football/grounds';
import { realRatingShown } from '../../../football/players/cards';
import { shownRating } from '../../../football/ratings';
import { headToHead, loadClubPage, type ClubPageData } from '../../../football/store/league';
import { OWN } from '../../../football/store/season';
import { position } from '../../../football/table';
import { go } from '../../../router';
import { Art, scoreLine } from '../Tonight';
import { loreOf } from '../../../football/fog/words';
import { clubFog } from '../../../football/store/fog';
import { weakSide } from '../../../football/matchday';
import { FactRow, Known } from '../world/Fog';
import { ResultMark } from './Table';
import { movesOf, opinionKnown, opinionOf, opinionWord, OPINION_INK, type Move } from '../../../football/market/relations';
import { relationSourceOf } from '../../../football/store/market';
import { Wiki } from './Wiki';
import { kitVars } from '../../../football/look/colours';
import { linesOf, lastThree, starOf } from '../../../football/look/clubPageLook';
import { shirtNumberOf, squadNumbers } from '../../../football/look/clubPageNumbers';
import { fmtDM } from '../../../football/look/people';
import { joinScore } from '../../../football/look/score';
import { ClubBar, Eleven, ManagerNotes, Spotlight, SquadLines, StarCard, type Member } from '../b12/clubpage/Parts';
import { ageAt } from '../../../football/world/time';
import { storyFact } from '../../../football/world/storyteller';

const WEAK: Record<string, string> = { left: 'Their left', middle: 'Through the middle', right: 'Their right' };
const nth = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

const clubKnown = (id: string): boolean => { try { clubById(id); return true; } catch { return false; } };

export function ClubPageView({ d, wiki = false }: { d: ClubPageData; wiki?: boolean }) {
  const { league: l, id } = d;
  if (!clubKnown(id)) return <p className="fb-s">{"That club isn't in this world."}</p>;
  const c = clubById(id);
  const tier = l.season.tierOf[id] ?? c.tier;
  const row = l.tables[tier]?.find((r) => r.id === id);
  const pos = row ? position(l.tables[tier], id) : undefined;
  const fog = clubFog(l.save, id);
  const k = fog.facts;
  const rivals = l.save.rivals.map((r) => r.clubId);
  // A drawn ground's shape is the club's stage (league spec §9): world 2's divisions map to the six old tiers.
  const ground = groundFor(c, stageIn(l.season, tier), rivals);
  const h = headToHead(d.all, id);
  const live = l.clubs.get(id);
  const style = live?.style ?? c.style;
  const lore = loreOf(id);
  const hidden = c.hidden ?? lore?.hiddenNew;
  const rel = relationSourceOf(l.save, d.all);
  const moves = movesOf(rel, id);
  if (wiki) return <Wiki d={d} />;
  const { xi, squad, everyone, manager, pastManagers } = d.world;
  const ownPage = id === OWN;
  const activation = l.save.switch3a;
  const ownTier = stageIn(l.season, l.season.tierOf[OWN]);
  const numbers = squadNumbers(everyone);
  const members = new Map<string, Member>(squad.map((p) => {
    const small = ownPage || !!p.habitId; // Brabo's own players, and those who left it, stay on the 20-point scale
    const age = ageAt(p, l.season.id - (activation?.season ?? l.season.id), activation?.seedDate ?? activation?.on ?? l.season.start);
    return [p.id, { p, age, num: shirtNumberOf(l.save, p, numbers), of: small ? 20 : 100, rating: small ? shownRating(realRatingShown(p.rating), ownTier) : p.rating }];
  }));
  const star = !ownPage ? starOf(xi) : undefined;
  const starMember = star && members.get(star.id);
  const full = !ownPage && xi.length >= 11;
  const former = !ownPage ? starOf(squad.filter((p) => p.habitId)) : undefined;
  const formerMember = former && members.get(former.id);
  const since = manager?.clubs.findLast((s) => s.clubId === id && !s.to)?.from;
  const today = l.save.lastPlayed ?? dayOfLogging(Date.now());
  const days = since ? Math.max(0, daysBetween(since, today)) : 0;
  // A stint that began with the world did not begin on that day: it reads "from before", as his own page does.
  const seed = activation ? { on: activation.on, date: activation.seedDate ?? activation.on } : undefined;
  const year = Number(today.slice(0, 4));
  const stint = manager?.clubs.findLast((s) => s.clubId === id && !s.to);
  const tenure = !stint ? undefined : seed && manager!.clubs[0] === stint && stint.from <= seed.on ? `In charge from before ${fmtDM(seed.date, year)}`
    : `${days} ${days === 1 ? 'day' : 'days'} in the job · since ${fmtDM(stint.from, year)}`;
  const pastLabelled = pastManagers.map((p) => ({ ...p, label: seed && p.from <= seed.on ? `until ${p.to ? fmtDM(p.to, year) : 'now'}` : p.to ? `${fmtDM(p.from, year)} to ${fmtDM(p.to, year)}` : `from ${fmtDM(p.from, year)}` }));
  return (
    <article className="fb-club fg b12-cp" style={kitVars(id)}>
      <ClubBar id={id} name={c.name} line={[tierName(tier), pos ? nth(pos) : undefined, ownPage ? undefined : fog.met ? 'met' : 'never met'].filter(Boolean).join(' · ')} last={row ? lastThree(row.form) : []} />
      {(manager || pastManagers.length > 0) && (
        <ManagerNotes club={id} manager={manager && { id: manager.id, name: manager.name }} tenure={tenure} quote={d.quote?.text} past={pastLabelled} />
      )}
      {full && <Eleven club={id} xi={xi} members={members} starId={star?.id} />}
      {starMember && <StarCard club={id} m={starMember} ringed={full} />}
      {formerMember && <Spotlight club={id} m={formerMember} />}
      {squad.length > 0 ? <SquadLines club={id} lines={linesOf(squad)} members={members} />
        : activation && !ownPage && <p className="fg-note">No players on record.</p>}
      <Known pct={fog.pct} />
      <div className="fg-row"><span>Founded</span><b>{[c.founded, c.city].filter(Boolean).join(', ') || 'Not on record'}</b></div>
      <section className="fb-card" aria-label="Ground">
        <span className="fb-lb">Ground</span>
        <Art svg={groundSvg(ground)} className="fb-groundart" />
        <span><b>{ground.name}</b><span className="fb-s"> · {ground.kind === 'own' ? 'a ground of their own' : `a ${tierName(tier)} ground`}</span></span>
      </section>
      <FactRow label="Rating" known={k.has('rating')} num>{live?.rating ?? c.rating ?? '?'}</FactRow>
      <FactRow label="How they play" known={k.has('style')}>{STYLES[style]?.say ?? style}</FactRow>
      <FactRow label="Weak side" known={k.has('weak')}>{WEAK[weakSide(id)]}</FactRow>
      <FactRow label="Known ability" known={k.has('known')}>{c.known.length ? c.known.map((a) => `${a.name}${a.data ? ' [data]' : ''}: ${a.text}`).join(' · ') : 'None'}</FactRow>
      <FactRow label="Hidden ability" known={k.has('hidden')}>{hidden ? `${hidden.name}${hidden.data ? ' [data]' : ''}: ${hidden.text}` : 'None found'}</FactRow>
      {!k.has('hidden') && lore?.hiddenTease && k.has('known') && <p className="fg-note">“{lore.hiddenTease}” · Your scout</p>}
      {!manager && !pastManagers.length &&
        <FactRow label="Their manager" known={k.has('manager')}>{lore ? `${lore.manager.name}: ${lore.manager.line}` : 'Not on file yet'}</FactRow>}
      <FactRow label="History" known={k.has('history')}>{lore?.history ?? c.lore}</FactRow>
      <Opinion known={opinionKnown(k, moves)} value={opinionOf(rel, id)} moves={moves} />
      {fog.pct < 100 && <p className="fg-note">Playing them lifts some of this. A scout lifts more, sooner.</p>}
      <section className="fb-card" aria-label="Head to head">
        <span className="fb-lb">Head to head</span>
        <div className="fb-h2h"><div><b>{h.w}</b><span>Won</span></div><div><b>{h.d}</b><span>Drawn</span></div><div><b>{h.l}</b><span>Lost</span></div></div>
        {h.meetings.slice(-3).reverse().map((m) => (
          <button key={m.id} type="button" className="fb-meet" onClick={() => go('/football/match', { id: m.id })}><ResultMark r={m.result} /><span>{scoreLine(m)}</span></button>
        ))}
      </section>
      <ClubWorldSections d={d} />
      {id === OWN && <button type="button" className="fb-btn" onClick={() => go('/football/club')}>Open the Club tab</button>}
      <button type="button" className="fb-btn" onClick={() => go('/football/club-page', { id, wiki: '1' })}>Read the {c.name} wiki</button>
    </article>
  );
}

export function ClubPage({ id, wiki }: { id: string; wiki?: boolean }) {
  const d = useLiveQuery(() => loadClubPage(id), [id]);
  if (d === undefined) return null;
  if (d === null) return <p className="fb-s">The league starts once you found the club.</p>;
  return <ClubPageView d={d} wiki={wiki} />;
}

const COMP: Record<string, string> = {
  league: 'League', bigcup: 'Big Cup', tiercup: 'Tier Cup', playoff: 'Play-offs', event: 'Event',
  worldcup: 'World Cup', continental: 'Continental Cup', clubworld: 'Club World Cup', friendly: 'Friendly',
};

function ClubWorldSections({ d }: { d: ClubPageData }) {
  const { fixtures, news, names } = d.world;
  const activation = d.league.save.switch3a;
  const name = (id: string) => {
    if (names.has(id)) return names.get(id)!;
    if (id === OWN || id === 'brabo') return 'Brabo United';
    try { return clubById(id).name; } catch { return id; }
  };
  return <>
    <section className="fb-card" aria-label="Fixtures and results">
      <span className="fb-lb">Fixtures and results</span>
      {fixtures.length === 0 && <span className="fb-s">No fixtures on record.</span>}
      {fixtures.map((m) => {
        const context = <span className="fb-s">{m.round ?? COMP[m.comp] ?? m.comp} · Season {m.season}, day {m.day}</span>;
        if (!m.score) return <div key={m.id}><b>{name(m.home)} v {name(m.away)} · Watch first</b><br />{context}</div>;
        return <details key={m.id}>
          <summary><b>{name(m.home)} {joinScore(m.score[0], m.score[1])} {name(m.away)}</b><br />{context}</summary>
          {m.scorers.length > 0 ? <ul className="fb-moments">{m.scorers.map((s, i) =>
            <li key={i}>{name(s.personId)} {s.minute}′{s.own ? ' (own goal)' : ''}</li>)}</ul>
            : <span className="fb-s">No scorers on record.</span>}
        </details>;
      })}
    </section>
    {(activation || news.length > 0 || d.news.length > 0) && <section className="fb-card" aria-label="News">
      <span className="fb-lb">News</span>
      {news.length === 0 && d.news.length === 0 ? <span className="fb-s">No news yet.</span> :
        <ul className="fb-moments">
          {news.slice(0, 4).map((s) => <li key={s.id}>{storyFact(s.facts, name)}</li>)}
          {d.news.slice(0, 4).map((n) => <li key={n.id}>{n.text}</li>)}
        </ul>}
    </section>}
  </>;
}

/** What a club thinks of Brabo (w-relations): −100 to 100, with what moved it. Fogged until you know their manager
 *  or have dealt with them. It changes deals and talks, never a match. */
function Opinion({ known, value, moves }: { known: boolean; value: number; moves: Move[] }) {
  if (!known) return <FactRow label="Their opinion of you" known={false} />;
  const word = opinionWord(value), ink = OPINION_INK[word];
  const half = Math.abs(value) / 2;
  return (
    <section className="op" aria-label={`Their opinion of you: ${word}, ${value}`}>
      <div className="fg-row" style={{ borderBottom: 0 }}><span>Their opinion of you</span><b style={{ color: ink }}>{word} <span className="num">{value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0'}</span></b></div>
      <div className="op-bar" aria-hidden="true"><i style={{ left: value < 0 ? `${50 - half}%` : '50%', width: `${half}%`, background: ink, boxShadow: `0 0 10px -2px ${ink}` }} /></div>
      <ul className="op-why">{moves.slice(-3).reverse().map((m, i) => <li key={i}><span>{m.why}</span><b className="num">{m.d > 0 ? `+${m.d}` : `−${-m.d}`}</b></li>)}</ul>
      <p className="fg-note">Friends give better loan terms; rivals deal harder. It never touches a match.</p>
    </section>
  );
}
