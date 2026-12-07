// Today's one Football card (spec §3.3). It changes through the day: last night's match sealed in the morning,
// half-time from 6 pm, and tonight's match waiting once the day is closed. It never shows a score.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDays, dayOfLogging } from '../../domain/dates';
import { clubCrestHtml, crestSvg } from '../../football/art/crest';
import { clubById } from '../../football/data/load';
import { loadTonight, type Tonight } from '../../football/store/hooks';
import { OWN } from '../../football/store/season';
import type { Fixture } from '../../football/store/tonight';
import type { FbSave, PausedMatch, StoredMatch } from '../../football/store/tables';
import { cupLabel, headOf } from '../../football/store/waiting';
import { AXES } from '../../football/types';
import { powerWarning } from '../../football/powerWarning';
import { back, go } from '../../router';
import { Aurora } from '../football/FootballHome';
import { Radar } from '../football/Radar';
import { Art } from '../football/Tonight';
import { NameLink } from '../football/b12/NameLink';

export type FootballCardState = 'sealed' | 'halftime' | 'evening' | 'none';
export const HALF_TIME_HOUR = 18;

/** Which face the card shows. The only time-of-day rule in Football: it changes the card, never the match. */
export function footballCardState(now: number, last?: StoredMatch, tonight?: Fixture, waiting?: PausedMatch): FootballCardState {
  if (!last && !tonight && !waiting) return 'none';
  const today = dayOfLogging(now);
  const playedToday = last?.date === today;
  if (last && !last.watched && playedToday) return 'evening';
  const hour = new Date(now).getHours();
  // The logging day runs to 4 am, so half-time lasts from 6 pm until then.
  if (tonight && !playedToday && (hour >= HALF_TIME_HOUR || hour < 4)) return 'halftime';
  if (waiting || (last && !last.watched)) return 'sealed';
  return 'none';
}

const name = (id: string) => (id === OWN ? 'Brabo United' : clubById(id).name);
const crest = (save: FbSave, id: string, size: number) => (id === OWN ? crestSvg(save.crest.step, save.crest.opt, size) : clubCrestHtml(clubById(id), size));

function Sealed({ m, save, title, line }: { m: StoredMatch; save: FbSave; title: string; line: string }) {
  return (
    <button type="button" className="fb-todaycard" onClick={() => go('/football/match', { id: m.id })}>
      <span className="fb-lb">{title}</span>
      <span className="fb-duel sm">
        <Art svg={crest(save, m.home, 40)} className="crest-ground sm" />
        <b className="fb-v" aria-hidden="true">v</b>
        <Art svg={crest(save, m.away, 40)} className="crest-ground sm" />
      </span>
      <span className="fb-s">{name(m.home)} v {name(m.away)}</span>
      <span className="fb-sealed">Sealed · {line}</span>
    </button>
  );
}

/** A match waiting to be watched (it is on the save, not yet stored): both crests, no score. */
function WaitingCard({ p, save }: { p: PausedMatch; save: FbSave }) {
  return (
    <button type="button" className="fb-todaycard" onClick={() => go('/football/match', { live: '1', id: p.id })}>
      <span className="fb-lb">Last night</span>
      <span className="fb-duel sm">
        <Art svg={crest(save, p.prep.home, 40)} className="crest-ground sm" />
        <b className="fb-v" aria-hidden="true">v</b>
        <Art svg={crest(save, p.prep.away, 40)} className="crest-ground sm" />
      </span>
      <span className="fb-s">{name(p.prep.home)} v {name(p.prep.away)}</span>
      {cupLabel(p) && <span className="fb-s">{cupLabel(p)}</span>}
      <span className="fb-sealed">Sealed · waiting to be watched</span>
    </button>
  );
}

export function FootballCardView({ state, t, last, waiting, now = Date.now() }: { state: FootballCardState; t?: Tonight | null; last?: StoredMatch; waiting?: PausedMatch; now?: number }) {
  if (state === 'none' || !t) return null;
  const save = t.save;
  const head = waiting ?? headOf(save);
  const warn = powerWarning(new Date(now), t.power.today, t.power.weekDone, t.power.perWeek);
  let body: React.ReactNode = null;
  if (state === 'sealed' && head) body = <WaitingCard p={head} save={save} />;
  else if (state === 'sealed' && last) body = <Sealed m={last} save={save} title="Last night" line="tap to watch" />;
  else if (state === 'evening' && last) body = <Sealed m={last} save={save} title="Tonight’s match" line="played, waiting for you" />;
  else if (state === 'halftime') {
    const weakest = AXES.filter((a) => !t.flags[a]).sort((a, b) => t.liveValues[a] - t.liveValues[b])[0];
    const presses = t.opp ? AXES.filter((a) => (t.opp!.presses[a] ?? 0) > 0) : [];
    body = (
      <button type="button" className="fb-todaycard" onClick={() => go('/football')}>
        <span className="fb-row"><span className="fb-lb">Half-time</span><span className="fb-s">{t.fixture?.label ?? ''}</span></span>
        <span className="fb-ht">
          <Radar values={t.liveValues} flags={t.flags} size={96} bare label="Tonight’s shape so far" />
          <span className="fb-col">
            <b>{t.opp ? `v ${t.opp.name}` : t.fixture?.round ?? 'Tonight'}</b>
            <span className="fb-s">{weakest ? `Weakest so far: ${weakest} ${Math.round(t.liveValues[weakest])}` : 'Nothing logged yet today'}</span>
            {presses.length > 0 && <span className="fb-s">They press on {presses.join(' and ')}</span>}
          </span>
        </span>
        <span className="fb-s">The match plays in the morning, once the day is done.</span>
        {warn && <span className="fb-s">{warn}</span>}
      </button>
    );
  }
  if (!body) return null;
  return <Aurora className="fb-todaywrap">{body}{state === 'evening' && warn && <span className="fb-s">{warn}</span>}</Aurora>;
}

/** The live card: the latest match and tonight's fixture. */
export function FootballCard({ now }: { now: number }) {
  const date = dayOfLogging(now);
  const got = useLiveQuery(async () => {
    const t = await loadTonight(date);
    if (!t) return { t: null, last: undefined };
    const last = await db.fbMatches.orderBy('date').last();
    return { t, last };
  }, [date]);
  if (!got?.t) return null;
  const waiting = headOf(got.t.save);
  return <FootballCardView state={footballCardState(now, got.last, got.t.fixture, waiting)} t={got.t} last={got.last} waiting={waiting} now={now} />;
}

/** Close the day's last screen: the two crests, the fixture, Watch now and Later (Later keeps it sealed). */
export function KickOffCard({ m, save, onWatch, onLater }: { m: StoredMatch; save: FbSave; onWatch: () => void; onLater: () => void }) {
  return (
    <Aurora className="fb-todaywrap fb-kickoff">
      <div className="fb-todaycard" role="group" aria-label="Kick-off">
        <span className="fb-lb">Kick-off</span>
        <span className="fb-duel sm">
          <Art svg={crest(save, m.home, 48)} className="crest-ground sm" />
          <b className="fb-v" aria-hidden="true">v</b>
          <Art svg={crest(save, m.away, 48)} className="crest-ground sm" />
        </span>
        <span className="fb-s">{name(m.home)} v {name(m.away)}</span>
        {m.round && <span className="fb-s">{m.round}</span>}
        <span className="fb-s">Your shape is fixed for tonight.</span>
        <span className="fb-btns">
          <button type="button" className="fb-btn" onClick={onLater}>Later</button>
          <button type="button" className="fb-btn pri" onClick={onWatch}>Watch now</button>
        </span>
      </div>
    </Aurora>
  );
}

/** A day closed after its match was played (finding 19, O42): the result once seen, else "in your parcel". */
export function PlayedCard({ ms, date }: { ms: StoredMatch[]; date: string }) {
  const last = dayOfLogging(Date.now());
  const when = date === addDays(last, -1) ? 'Played last night' : `Played ${new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })}`;
  return (
    <Aurora className="fb-todaywrap fb-kickoff">
      <div className="fb-todaycard" role="group" aria-label={when}>
        <span className="fb-lb">{when}</span>
        {ms.map((m) => {
          const h = m.home === OWN ? m.score : [m.score[1], m.score[0]];
          return (
            <span key={m.id} className="fb-s">
              {m.watched ? <b><NameLink kind="club" id={m.home}>{name(m.home)}</NameLink> {h[0]}–{h[1]} <NameLink kind="club" id={m.away}>{name(m.away)}</NameLink></b> : <b>{name(m.home)} v {name(m.away)}</b>}
              {m.round ? ` · ${m.round}` : ''}
            </span>
          );
        })}
        {ms.some((m) => !m.watched) && <span className="fb-s">{ms.length > 1 ? 'They are' : 'It is'} in your parcel.</span>}
        <span className="fb-btns">
          <button type="button" className="fb-btn pri" onClick={() => go('/football')}>{ms.some((m) => !m.watched) ? 'Open the parcel' : 'See Football'}</button>
        </span>
      </div>
    </Aurora>
  );
}

/** Close the day's last screen: the closed day's match once it is played, else tonight's fixture waiting for the morning. */
export function DayKickOff({ date }: { date: string }) {
  const got = useLiveQuery(async () => {
    const save = await db.fbSave.get('save');
    const ms = save ? (await db.fbMatches.where('date').equals(date).toArray()).filter((x) => x.home === OWN || x.away === OWN) : [];
    const m = ms[0];
    const t = save && !m ? await loadTonight(date) : null;
    return save ? { save, m, ms, t } : null;
  }, [date]);
  if (!got) return null;
  if (got.m && date < dayOfLogging(Date.now())) return <PlayedCard ms={got.ms} date={date} />;
  if (got.m) return <KickOffCard m={got.m} save={got.save} onWatch={() => go('/football/match', { id: got.m!.id })} onLater={() => back('/today')} />;
  if (!got.t?.fixture) return null;
  return (
    <Aurora className="fb-todaywrap fb-kickoff">
      <div className="fb-todaycard" role="group" aria-label="Tonight’s match">
        <span className="fb-lb">Tonight’s match</span>
        <span className="fb-s">{got.t.fixture.label}</span>
        <span className="fb-s">It plays in the morning, once the day is done, and waits for you on Today.</span>
      </div>
    </Aurora>
  );
}
