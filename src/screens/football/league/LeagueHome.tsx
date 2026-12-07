// The League section: the table first, then the pyramid, the calendar and the cups, one tap apart.
import { useLiveQuery } from 'dexie-react-hooks';
import type { CSSProperties } from 'react';
import { clubById } from '../../../football/data/load';
import { clubCrestHtml, crestSvg } from '../../../football/art/crest';
import { ordinal } from '../../../football/habitLines';
import type { Row } from '../../../football/table';
import { Art } from '../world/Fog';
import { NameLink } from '../b12/NameLink';
import { loadLeague, type League } from '../../../football/store/league';
import { OWN } from '../../../football/store/season';
import type { Tier } from '../../../football/types';
import { useRoute } from '../../../router';
import { Calendar, TonightLead } from './Calendar';
import { fixtureFor } from '../../../football/store/tonight';
import { ContinentalView, Cup } from './Cups';
import { Events, eventRows } from './Events';
import { NewsView, useNews } from './News';
import { PYRAMID } from '../../../football/pyramid/shape';
import { PAIRCUP_ID } from '../../../football/pyramid/cups';
import { EveryDivision, FullTable2, LeagueHome2 } from './League2';

/** The day the league finished this season, as "15 Nov". */
export const endedOn = (l: League) => { const d = l.season.leagueEnded?.date ?? l.season.dates[Math.max(0, ...Object.keys(l.season.dates).map(Number))]; return d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'this season'; };

export const LEAGUE_VIEWS = [
  { id: 'table', label: 'Table' },
  { id: 'pyramid', label: 'Pyramid' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'cups', label: 'Cups' },
  // World 2 (LG-4): the full table of 12 behind the League's top four, and every division with its fog.
  { id: 'full', label: 'The full table' },
  { id: 'divisions', label: 'Every division' },
] as const;
export type LeagueView = (typeof LEAGUE_VIEWS)[number]['id'] | 'news';

export function LeagueView({ l, view, tier, extra, n }: { l: League; view: LeagueView; tier?: Tier; extra?: Partial<Record<LeagueView, React.ReactNode>>; n?: { news: import('../../../football/store/tables').FbNews[]; matches: import('../../../football/store/tables').StoredMatch[]; today: string } }) {
  const mine = l.season.tierOf[OWN];
  if (view === 'table' && !tier) return <><LeagueHome2 l={l} n={n} />{extra?.table ?? null}</>;
  if ((view === 'full' || (view === 'table' && tier === mine))) return <FullTable2 l={l} />;
  if ((view === 'divisions' || view === 'pyramid' || view === 'table')) return <EveryDivision l={l} tier={tier} />;
  return (
    <>
      {view === 'news' && n && <NewsView news={n.news} matches={n.matches} today={n.today} />}
      {view === 'calendar' && (
        <Calendar
          season={l.save.season}
          today={l.save.phase === 'season' ? l.save.day : 0}
          cont={Boolean(l.season.continental?.field.includes(OWN))}
          matches={l.matches}
          events={eventRows(l.matches).map((r, i) => ({ day: i + 1, label: `${r.label}: ${r.text}`, result: r.result }))}
          lead={(() => {
            const f = fixtureFor(l.save, l.season);
            if (!f) return null;
            const us = crestSvg(l.save.crest.step, l.save.crest.opt, 44);
            const name = f.opp ? <NameLink kind="club" id={f.opp}>{clubById(f.opp).name}</NameLink> : f.round ?? f.label;
            return <TonightLead us={us} them={f.opp ? clubCrestHtml(clubById(f.opp), 44) : undefined} name={name} line={[f.label, f.opp ? f.round : undefined, f.opp ? (f.braboHome ? 'at home' : 'away') : undefined].filter(Boolean).join(' · ')} />;
          })()}
        />
      )}
      {view === 'cups' && (
        <>
          <Events event={l.save.phase === 'event' ? l.save.event : undefined} matches={l.matches} />
          {l.season.continental && (l.season.continental.field.includes(OWN) || mine === 1) && <ContinentalView c={l.season.continental} tierOf={l.season.tierOf} />}
          <Cup b={l.season.bigcup} tierOf={l.season.tierOf} own={crestSvg(l.save.crest.step, l.save.crest.opt, 56)} />
          {l.season.tiercups[PAIRCUP_ID] && <Cup b={l.season.tiercups[PAIRCUP_ID]} tierOf={l.season.tierOf} own={crestSvg(l.save.crest.step, l.save.crest.opt, 56)} />}
        </>
      )}
      {extra?.[view] ?? null}
    </>
  );
}


/** The League's head (board 19, l19-home): your crest beside your position, the division and how far in. */
export function LeagueHead({ crest, pos, division, line }: { crest: string; pos: number; division: string; line: string }) {
  const word = pos ? ordinal(pos) : '';
  return (
    <div className="lh19">
      <span className="cr"><Art svg={crest} className="crest-ground" /></span>
      <div>
        <b className="fb-num" aria-label={pos ? word : 'No position yet'}>{pos ? <>{pos}<sup>{word.slice(String(pos).length)}</sup></> : '–'}</b>
        <strong>{division}</strong>
        <span>{line}</span>
      </div>
    </div>
  );
}

const ZONE_INK = { up: '#ffd36b', po: '#c2b2ff', dn: '#93c3dc' } as const;
const ZONE_WORD = { up: 'promotion place', po: 'play-off place', dn: 'relegation place' } as const;
/** Every crest in table order, the zones as a line under them and in words for a screen reader. `up` and `down`
 *  are how many go up and down (0 where none do); third to sixth are the play-offs wherever clubs go up. */
export function CrestLadder({ rows, own, up, down, division }: { rows: Row[]; own: string; up: number; down: number; division: string }) {
  const zone = (pos: number) => (pos <= up ? 'up' : up && pos >= 3 && pos <= 6 ? 'po' : down && pos > rows.length - down ? 'dn' : undefined);
  return (
    <ol className="ld19" aria-label={`${division} in order, by crest`}>
      {rows.map((r, i) => {
        const me = r.id === OWN;
        const z = zone(i + 1);
        const name = me ? 'Brabo United (you)' : clubById(r.id).name;
        return (
          <li key={r.id} className={me ? 'me' : undefined} aria-label={`${i + 1}, ${name}${z ? `, ${ZONE_WORD[z]}` : ''}`} style={{ '--zc': z ? ZONE_INK[z] : 'rgba(243, 238, 230, .2)', '--d': `${0.2 + i * 0.06}s` } as CSSProperties}>
            <Art svg={me ? own : clubCrestHtml(clubById(r.id), 24)} className="crest-ground sm" /><i aria-hidden="true">{i + 1}</i>
          </li>
        );
      })}
    </ol>
  );
}

export function LeagueHome() {
  const { params } = useRoute();
  const l = useLiveQuery(loadLeague, []);
  const n = useNews();
  if (l === undefined) return null;
  if (l === null) return <p className="fb-s">The league starts once you found the club.</p>;
  const view = (params.get('view') === 'news' ? 'news' : LEAGUE_VIEWS.find((v) => v.id === params.get('view'))?.id ?? 'table') as LeagueView;
  const tq = Number(params.get('tier'));
  return <LeagueView l={l} view={view} n={n} tier={tq >= 1 && tq <= PYRAMID.length ? (tq as Tier) : undefined} />;
}
