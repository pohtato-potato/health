// The morning parcel (matchday §4, k-parcel, p3-shut, p3-result, p3-scout) and the ground at night (d-closed B,
// p3-night). The parcel has its own dawn look: sealed tiles, each edged in its own colour, opened one at a time.
// The result tile offers Watch or Skip before any score; it calls the match only through `matchGate`.
import type { CastNote } from '../../football/store/cast';
import { useEffect, useState } from 'react';
import { answerPhysio } from '../../db/actions';
import { addDays, type DayKey } from '../../domain/dates';
import { PHYSIO_ANSWERS, physioLine, type PhysioAnswer } from '../../domain/treatment';
import { clubCrestHtml, crestSvg } from '../../football/art/crest';
import { clubById } from '../../football/data/load';
import { cameIn, forTheMorning, PARCEL_MAX, TILE, type TileKind } from '../../football/parcel';
import { holdTalk, openParcel, type Parcel, type TalkOffer } from '../../football/store/around';
import type { Tonight } from '../../football/store/hooks';
import { matchGate } from '../../football/store/matchGate';
import { markNightWatched, markWatched } from '../../football/store/save';
import { OWN } from '../../football/store/season';
import type { FbNews, FbSave, PausedMatch, StoredMatch } from '../../football/store/tables';
import { cupLabel } from '../../football/store/waiting';
import { TALK_AGENT, talkTarget, type TalkPick } from '../../football/talks';
import { RunLine } from './RunCard';
import { NameLink } from './b12/NameLink';
import { useHabitIds } from './b12/useHabitIds';
import { habitLinkable } from '../../football/look/linkText';
import { go } from '../../router';
import { AXIS_INK } from '../../ui/inks';
import '../../styles/matchday.css';
import { tierName } from '../../football/data/load';
import type { Tier } from '../../football/types';
import { leadLine, type ScoutReport } from '../../football/fog/report';
import { ClubBadge, FactRow, Known, factLabel, factText } from './world/Fog';
import { Action, HelpButton } from '../../ui/kit/Kit';
import { Icon } from '../../ui/Icon';
import { PARCEL_HOW } from './howDaily';
import type { ResearchGain } from '../../football/tree/types';
import { WHY_WORDS } from '../../football/tree/words';
import { speakerTag } from './story/Chat';
import '../../styles/look-tonight.css';

function Art({ svg, className }: { svg: string; className?: string }) {
  return <span className={className ? `fb-art ${className}` : 'fb-art'} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}
// The club's first word reads better than its three-letter code at 360 px, as on Today.
const shortName = (id: string) => { if (id === OWN) return 'Brabo'; const n = clubById(id).name; const w = n.split(' ')[0]; return w.length >= 4 && w.length <= 12 ? w : clubById(id).short || n; };
const nameOf = (id: string) => (id === OWN ? 'Brabo United' : clubById(id).name);
const crest = (save: FbSave, id: string, size: number) => (id === OWN ? crestSvg(save.crest.step, save.crest.opt, size) : clubCrestHtml(clubById(id), size));
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (d: string) => WEEKDAY[new Date(`${d}T12:00:00`).getDay()];
const fmtN = (n: number) => n.toLocaleString('en-GB');
/** Shown only as a time stamp; nothing in the game reads it. */
const clockAt = (ms: number) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

// Where the owner is in the parcel survives a trip to the match screen (Watch) and back.
const KEY = 'health.parcel';
const readAt = (date: string): number => { try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { date: string; at: number } | null; return v?.date === date ? v.at : -1; } catch { return -1; } };
const keepAt = (date: string, at: number) => { try { sessionStorage.setItem(KEY, JSON.stringify({ date, at })); } catch { /* starts sealed next time */ } };

function Sealed({ tiles, small, from = 0 }: { tiles: TileKind[]; small?: boolean; from?: number }) {
  return (
    <>
      {tiles.map((k, i) => (
        <div key={k} className={`md-tile lt-sealed${small ? ' small' : ''}`} style={{ '--ink': TILE[k].ink, '--i': i } as React.CSSProperties}>
          <span className="seal">{from + i + 1}</span><b>{TILE[k].title}</b>{!small && <span className="md-q lt-lock"><Icon name="lock" size={16} stroke={2} />sealed</span>}
        </div>
      ))}
    </>
  );
}

/** The parcel, from the sealed view through each tile to the last. */
export function ParcelView({ t, p: live }: { t: Tonight; p: Parcel }) {
  // Keep the original tiles while the parcel is open. Watching or skipping can deliver the night's staff report.
  const [fixed] = useState(live);
  const habits = useHabitIds();
  const [at, setAt] = useState(() => readAt(t.date));
  const [clubAt, setClubAt] = useState<number>();
  const staff = live.club.filter((line) => line.id.includes(':staff:') && !fixed.club.some((n) => n.id === line.id));
  if (staff.length && clubAt === undefined && at < PARCEL_MAX - 1 && !fixed.tiles.includes('club')) {
    setClubAt(Math.max(at + 1, fixed.tiles.indexOf('world') + 1, fixed.tiles[0] === 'result' ? 1 : 0));
  }
  const tiles = [...fixed.tiles];
  if (clubAt !== undefined) tiles.splice(clubAt, 0, 'club');
  const p = { ...fixed, tiles: tiles.slice(0, PARCEL_MAX), club: [...fixed.club, ...staff], result: live.result ?? fixed.result, waiting: live.waiting };
  useEffect(() => keepAt(t.date, at), [t.date, at]);
  const n = p.tiles.length;
  const next = () => {
    if (at + 1 < n) { setAt(at + 1); window.scrollTo(0, 0); return; }
    void openParcel(t.date);
  };
  if (at < 0) {
    return (
      <main className="md-page dawn">
        <div className="md-in">
          <div className="md-top lt-ptop"><span className="md-cap">{weekday(t.date)} morning</span><span className="md-q">{cameIn(n)}</span><HelpButton how={PARCEL_HOW} /></div>
          <h1 className="md-h lt-ph">The morning parcel</h1>
          <Sealed tiles={p.tiles} />
          <div className="md-fill" />
          <Action wide onClick={() => setAt(0)}>Open the first</Action>
        </div>
      </main>
    );
  }
  const k = p.tiles[Math.min(at, n - 1)];
  const last = at >= n - 1;
  return (
    <main className="md-page dawn">
      <div className="md-in">
        <div className="md-top lt-ptop">
          <span className="md-cap" style={{ color: TILE[k].ink }}>{at + 1} of {n} · {TILE[k].title.toLowerCase()}</span>
          <button type="button" className="md-nav-go md-q" onClick={next} style={{ minHeight: 44, minWidth: 64, textAlign: 'right', background: 'none', border: 0, color: 'inherit', font: 'inherit', cursor: 'pointer' }}>{last ? 'Done' : 'Tap to go on'}</button>
        </div>
        <div key={at} className="lt-unseal" style={{ '--ink': TILE[k].ink } as React.CSSProperties}>
        {k === 'result' && (p.waiting || p.result) && <ResultTile waiting={p.waiting} m={p.result} save={t.save} today={t.date} onNext={next} last={last} habits={habits} />}
        {k === 'result' && live.others.length > 0 && <NightResults ms={live.others} />}
        {k === 'world' && p.world && <>
          <h2 className="md-h">{TILE.world.title}</h2>
          <div className="md-tile col">
            {p.world.headline && <b>{p.world.headline}</b>}
            {p.world.related && <span>{p.world.related}</span>}
          </div>
          <Next onNext={next} last={last} />
        </>}
        {k === 'club' && <ClubTile news={p.club} onNext={next} last={last} />}
        {k === 'squad' && <>
          <div className="md-tile col" style={{ '--ink': TILE.squad.ink } as React.CSSProperties}>
            <ul className="lt-list">{p.squad.map((n) => <li key={n.id}>{n.text}</li>)}</ul>
          </div>
          <Next onNext={next} last={last} />
        </>}
        {k === 'chat' && <ChatTile lines={p.chat} onNext={next} last={last} />}
        {k === 'table' && <TableTile date={t.date} onNext={next} last={last} />}
        {k === 'talks' && <TalksTile offers={p.talks} date={t.date} onNext={next} last={last} />}
        {k === 'scout' && <ScoutTile t={t} scouts={p.scouts} onNext={next} last={last} />}
        {k === 'academy' && <AcademyTile t={t} onNext={next} last={last} />}
        {k === 'cast' && p.cast && <CastTile note={p.cast} onNext={next} last={last} />}
        {k === 'video' && t.morning.video && <VideoTile lines={t.morning.video.lines} onNext={next} last={last} />}
        {k === 'research' && <ResearchTile gains={p.research} date={t.date} onNext={next} last={last} />}
        {k === 'pack' && <PackTile n={p.packs} date={t.date} onNext={next} last={last} />}
        </div>
        <div className="md-fill" />
        <Sealed tiles={p.tiles.slice(at + 1, at + 4)} small from={at + 1} />
      </div>
    </main>
  );
}

/** The tile's way on: the one glowing action unless the tile has its own (then it is quiet). */
const Next = ({ onNext, last, label, quiet }: { onNext: () => void; last: boolean; label?: string; quiet?: boolean }) => (
  <Action wide quiet={quiet} onClick={onNext}>{label ?? (last ? 'Done' : 'Next')}</Action>
);

const WORD = { W: 'won', D: 'drew', L: 'lost' } as const;
/** p3-result with the owner's change (11 Nov): Watch or Skip first, the score only after one of them. */
/** "Last night" for yesterday's match, the weekday for an older one. */
const nightOf = (date: DayKey, today: DayKey): string => (date === addDays(today, -1) ? 'Last night' : new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }));
export function ResultTile({ waiting, m, save, today, onNext, last, habits }: { waiting?: PausedMatch; m?: StoredMatch; save: FbSave; today?: DayKey; onNext: () => void; last: boolean; habits?: ReadonlySet<string> }) {
  const [busy, setBusy] = useState(false);
  // Waiting on the save (Fork A's paused match), or finished by the assistant at 4 am and not seen yet.
  if (waiting || !m || !m.watched) {
    const f = waiting ? { home: waiting.prep.home, away: waiting.prep.away, round: waiting.prep.round } : m!;
    const watch = () => (waiting ? matchGate.watch(waiting.id) : go('/football/match', { id: m!.id }));
    const skip = async () => { setBusy(true); try { if (waiting) await matchGate.skip(waiting.id); else await markNightWatched(m!.date); } finally { setBusy(false); } };
    return (
      <>
        <h2 className="md-h">{today ? nightOf(waiting?.date ?? m!.date, today) : 'Last night'}: {shortName(f.home)} v {shortName(f.away)}</h2>
        <div className="md-tile col" style={{ '--ink': TILE.result.ink } as React.CSSProperties}>
          <div className="md-duel">
            <figure><Art svg={crest(save, f.home, 56)} className="crest-ground sm" /><figcaption>{shortName(f.home)}</figcaption></figure>
            <span className="v" aria-hidden="true">v</span>
            <figure><Art svg={crest(save, f.away, 56)} className="crest-ground sm" /><figcaption>{shortName(f.away)}</figcaption></figure>
          </div>
          <p className="md-q" style={{ margin: 0, textAlign: 'center' }}>{(waiting && cupLabel(waiting)) ?? f.round ?? 'League'}. {waiting ? 'Waiting to be watched. Watch it, or skip and your assistant makes the calls.' : 'The line-up was set last night; the score waits for you.'}</p>
        </div>
        <div className="md-btns">
          <Action wide disabled={busy} onClick={watch}>Watch</Action>
          <Action wide quiet disabled={busy} onClick={() => void skip()}>Skip</Action>
        </div>
      </>
    );
  }
  const h = m.home === OWN ? m.score : [m.score[1], m.score[0]];
  const opp = m.opp;
  const scorer = m.credits?.find((c) => c.kind === 'goal');
  return (
    <>
      <div className="md-beam" role="img" aria-label={`${nameOf(m.home)} ${h[0]}, ${nameOf(m.away)} ${h[1]}`}><span className="md-big">{h[0]}–{h[1]}</span></div>
      <div className="md-score">
        <span><Art svg={crest(save, m.home, 30)} className="crest-ground sm" />{shortName(m.home)} {h[0]}</span>
        <span>{h[1]} {shortName(m.away)}<Art svg={crest(save, m.away, 30)} className="crest-ground sm" /></span>
      </div>
      <h2 className="md-h">You {WORD[m.result]} against <NameLink kind="club" id={opp}>{nameOf(opp)}</NameLink>.</h2>
      <p style={{ margin: 0 }}>{m.round ?? 'League'}{m.pens ? `, ${m.pens[0]}–${m.pens[1]} on penalties` : ''}{scorer ? <>. {habitLinkable(scorer.player, habits) ? <NameLink kind="habit" id={scorer.player}>{scorer.name}</NameLink> : scorer.name} scored.</> : '.'}</p>
      <RunLine upTo={m.date} />
      <div className="md-btns">
        <Action wide quiet onClick={() => go('/football/match', { id: m.id })}>Watch it</Action>
        <Next onNext={onNext} last={last} />
      </div>
    </>
  );
}

/**
 * League pace (O36): the night's other matches under the lead one. Each keeps Watch or Skip before its score, as the
 * lead does; the assistant made their calls.
 */
export function NightResults({ ms }: { ms: StoredMatch[] }) {
  return (
    <section className="md-tile col" style={{ '--ink': TILE.result.ink } as React.CSSProperties} aria-label="Also last night">
      <b>Also last night: {ms.length === 1 ? 'one more match' : `${ms.length} more matches`}</b>
      <p className="md-q" style={{ margin: 0 }}>Your assistant made the calls in these.</p>
      <ul className="md-night">
        {ms.map((m) => {
          const h = m.home === OWN ? m.score : [m.score[1], m.score[0]];
          return (
            <li key={m.id}>
              <span className="md-night-what">{m.round ?? 'League'}: {shortName(m.home)} v {shortName(m.away)}</span>
              {!m.watched ? (
                <span className="md-night-btns">
                  <button type="button" className="md-btn sm" onClick={() => go('/football/match', { id: m.id })}>Watch</button>
                  <button type="button" className="md-btn ghost sm" onClick={() => void markWatched(m.id)}>Skip</button>
                </span>
              ) : (
                <span className="md-night-score"><span><b>{h[0]}–{h[1]}</b> {RESULT_WORD[m.result]}{m.pens ? `, ${m.pens[0]}–${m.pens[1]} on penalties` : ''}</span> <button type="button" className="md-btn ghost sm" onClick={() => go('/football/match', { id: m.id })}>Watch it</button></span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
const RESULT_WORD = { W: 'won', D: 'drew', L: 'lost' } as const;

function TableTile({ date, onNext, last }: { date: string; onNext: () => void; last: boolean }) {
  const [said, setSaid] = useState<{ a: PhysioAnswer; back?: string } | null>(null);
  return (
    <>
      <h2 className="md-h">The physio has one question.</h2>
      <div className="md-tile col" style={{ '--ink': TILE.table.ink } as React.CSSProperties}>
        <p style={{ margin: 0 }}>How are you feeling against yesterday?</p>
        <div className="md-opts" role="group" aria-label="How are you feeling">
          {PHYSIO_ANSWERS.map((o) => (
            <button key={o.id} type="button" aria-pressed={said?.a === o.id} style={{ fontFamily: 'var(--ab)', fontSize: 16 }} disabled={!!said}
              onClick={() => void answerPhysio(date, o.id).then((back) => setSaid({ a: o.id, back }))}>{o.label}</button>
          ))}
        </div>
        {said && <p style={{ margin: 0 }}>{physioLine(said.a, said.back)}</p>}
      </div>
      <p className="md-q">The rotation squad plays tonight, as on every sick day.</p>
      <Next onNext={onNext} last={last} />
    </>
  );
}

function TalksTile({ offers, date, onNext, last }: { offers: TalkOffer[]; date: string; onNext: () => void; last: boolean }) {
  const [done, setDone] = useState<Record<string, number>>({});
  return (
    <>
      <h2 className="md-h">A new season. The agents are in.</h2>
      {offers.map((o) => {
        const a = TALK_AGENT[o.habit];
        const ink = o.habit === 'steps' ? AXIS_INK.Pace : AXIS_INK.Fuel;
        const set = done[o.habit];
        const pick = (p: TalkPick) => void holdTalk(o, p, date).then((to) => setDone((d) => ({ ...d, [o.habit]: to })));
        return (
          <div key={o.habit} className="md-tile col" style={{ '--ink': ink } as React.CSSProperties}>
            <b style={{ color: ink }}>{a.name}</b>
            <p style={{ margin: 0 }}>Over the last six weeks, the middle of your {o.days} logged days was {fmtN(o.ask)} {a.unit}. They ask for that as the target.</p>
            <div className="md-row"><span>Now</span><b className="md-h" style={{ fontSize: 20 }}>{fmtN(o.current)} {a.unit}</b></div>
            {set === undefined ? (
              <div className="md-btns" style={{ flexDirection: 'column' }}>
                <button type="button" className="md-btn" onClick={() => pick('sign')}>Sign · {fmtN(o.ask)}</button>
                <div className="md-btns">
                  <button type="button" className="md-btn ghost" onClick={() => pick('haggle')}>Haggle · {fmtN(talkTarget(o.habit, 'haggle', o.current, o.ask))}</button>
                  <button type="button" className="md-btn ghost" onClick={() => pick('hold')}>Hold</button>
                </div>
              </div>
            ) : <p style={{ margin: 0 }}><b>{set > o.current ? `New target: ${fmtN(set)} ${a.unit}, from today.` : `Held at ${fmtN(set)} ${a.unit}. No change.`}</b></p>}
          </div>
        );
      })}
      <p className="md-q">Targets only ever rise here, and only when you say so.</p>
      <Next quiet={Object.keys(done).length < offers.length} onNext={onNext} last={last} />
    </>
  );
}

/** Scouts back from trips that ended yesterday (desk spec §4). */
function ScoutTile({ t, scouts, onNext, last }: { t: Tonight; scouts: Parcel['scouts']; onNext: () => void; last: boolean }) {
  return (
    <>
      {scouts.reports.map((r, i) => <ScoutReportCard key={`${r.target}:${i}`} r={r} t={t} day={t.date} people={scouts.people} />)}
      {scouts.leads.map((l) => <p key={`${l.club}:${l.player}`} style={{ margin: 0 }}>Your scout also spotted {l.player} at {l.clubName}: a loan target, kept for the loan market.</p>)}
      <Next onNext={onNext} last={last} />
    </>
  );
}

function VideoTile({ lines, onNext, last }: { lines: string[]; onNext: () => void; last: boolean }) {
  return (
    <>
      {lines.map((line) => <p key={line} style={{ margin: 0 }}>{line}</p>)}
      <Next onNext={onNext} last={last} />
    </>
  );
}

function ScoutReportCard({ r, t, day, people }: { r: ScoutReport; t: Tonight; day: string; people: Parcel['scouts']['people'] }) {
  const names = r.people?.flatMap((id) => people[id] ? [{ id, ...people[id] }] : []) ?? [];
  const players = names.length > 0 && (
    <ul>{names.map((p) => <li key={p.id}>{p.name} · Rating {p.rating} · Potential {p.potential}</li>)}</ul>
  );
  if (!r.club) {
    return (
      <>
        <div className="md-tile col fg" style={{ '--ink': TILE.scout.ink } as React.CSSProperties}>
          <div className="md-row"><b className="md-h" style={{ fontSize: 22 }}>{r.name}</b></div>
          <Known pct={r.after} from={r.before} label="Seen" />
          <p className="md-q" style={{ margin: 0 }}>{names.length ? null : r.clubs ? `${r.clubs} ${r.clubs === 1 ? 'club' : 'clubs'} gave up ${r.thin ? 'their crest and rating' : 'their crest, rating and style'}.` : 'Nothing new turned up.'}</p>
          {players}
          <button type="button" className="md-btn ghost" onClick={() => go('/football/atlas', { layer: r.target === 'abroad' ? 'abroad' : r.target.slice(4) })}>See the atlas</button>
        </div>
        <p style={{ margin: 0 }}>“{r.line}” <span className="md-q">Your scout</span></p>
        {r.lead && <p className="md-q" style={{ margin: 0 }}>{leadLine(r, day)}</p>}
      </>
    );
  }
  const id = r.club;
  const tier = r.tier;
  const met = t.save.met.includes(id);
  const hiddenNow = r.hidden.slice(0, 2);
  return (
    <>
      <div className="md-tile col fg" style={{ '--ink': TILE.scout.ink } as React.CSSProperties}>
        <div className="md-row" style={{ justifyContent: 'flex-start', gap: 12 }}>
          <ClubBadge id={id} size={48} />
          <span><b className="md-h" style={{ fontSize: 22 }}>{r.name}</b><br /><span className="md-q">{[tier ? tierName(tier as Tier) : 'Abroad', met ? 'met' : 'met never'].join(' · ')}</span></span>
        </div>
        <Known pct={r.after} from={r.before} />
        {r.found.filter((f) => f !== 'kit').map((f) => <FactRow key={f} label={factLabel(f)} known num={f === 'rating'}>{factText(id, f)}</FactRow>)}
        {players}
        {hiddenNow.map((f) => <FactRow key={f} label={factLabel(f)} known={false} />)}
      </div>
      <p style={{ margin: 0 }}>“{r.line}” <span className="md-q">Your scout</span></p>
      {r.lead && <p className="md-q" style={{ margin: 0 }}>{leadLine(r, day)}</p>}
      <button type="button" className="md-btn ghost" onClick={() => go('/football/club-page', { id })}>Their page</button>
    </>
  );
}

function AcademyTile({ t, onNext, last }: { t: Tonight; onNext: () => void; last: boolean }) {
  return (
    <>
      <h2 className="md-h">The academy grew overnight.</h2>
      {t.morning.grew.map((g) => (
        <div key={g.name} className="md-tile" style={{ '--ink': TILE.academy.ink } as React.CSSProperties}>
          <b>{g.name}</b><span className="md-h" style={{ fontSize: 22, color: TILE.academy.ink }}>+{g.n}</span>
        </div>
      ))}
      <p className="md-q">Kept bedtimes and kept lights-out pledges grow them.</p>
      <div className="md-btns">
        <Action wide quiet onClick={() => go('/football/academy')}>The academy</Action>
        <Next onNext={onNext} last={last} />
      </div>
    </>
  );
}

/** The cast's note (Fork B's seam): a line or two, warm or cool, and a rank scene waiting. */
function CastTile({ note, onNext, last }: { note: CastNote; onNext: () => void; last: boolean }) {
  return (
    <>
      {note.lines.map((l) => (
        <div key={l.member} className="md-tile col" style={{ '--ink': TILE.cast.ink } as React.CSSProperties}>
          <b style={{ color: TILE.cast.ink }}>{l.name}</b>
          <span>{l.text}</span>
        </div>
      ))}
      <div className="md-btns">
        {note.scene && <Action wide quiet onClick={() => go('/football/cast', { scene: `${note.scene!.member}:${note.scene!.rank}` })}>A new scene</Action>}
        <Next onNext={onNext} last={last} />
      </div>
    </>
  );
}

/** The tour's or the museum's research, paid yesterday (ledger O40). */
/** O41 11 (O42): who and what arrived at the club yesterday, each in its own line. */
function ChatTile({ lines, onNext, last }: { lines: Parcel['chat']; onNext: () => void; last: boolean }) {
  return (
    <>
      <div className="md-tile col" style={{ '--ink': TILE.chat.ink } as React.CSSProperties}>
        <ul className="lt-list">{lines.map((l) => <li key={l.id}><b style={{ color: TILE.chat.ink }}>{speakerTag(l.speaker)}</b> {l.text}</li>)}</ul>
      </div>
      <div className="md-btns">
        <Action wide quiet onClick={() => go('/football/story/chat')}>The dressing room</Action>
        <Next onNext={onNext} last={last} />
      </div>
    </>
  );
}

function ClubTile({ news, onNext, last }: { news: FbNews[]; onNext: () => void; last: boolean }) {
  return (
    <>
      <div className="md-tile col" style={{ '--ink': TILE.club.ink } as React.CSSProperties}>
        <span className="md-big" style={{ color: TILE.club.ink }}>{news.length}</span>
        <b style={{ flex: 'none' }}>{news.length === 1 ? 'thing new at the club' : 'things new at the club'}</b>
        <ul className="lt-list">{news.map((n) => <li key={n.id}>{n.text}</li>)}</ul>
      </div>
      <div className="md-btns"><Next onNext={onNext} last={last} /></div>
    </>
  );
}

function ResearchTile({ gains, date, onNext, last }: { gains: ResearchGain[]; date: string; onNext: () => void; last: boolean }) {
  const n = gains.reduce((t, g) => t + g.n, 0);
  return (
    <>
      <div className="md-tile col" style={{ '--ink': TILE.research.ink } as React.CSSProperties}>
        <span className="md-big" style={{ color: TILE.research.ink }}>+{n}</span>
        <b style={{ flex: 'none' }}>research for the tree</b>
        <ul className="lt-list">{gains.map((g, i) => <li key={i}><b>+{g.n}</b> {WHY_WORDS[g.why]}{g.note ? `: ${g.note.charAt(0).toLowerCase()}${g.note.slice(1)}` : ''}</li>)}</ul>
      </div>
      <div className="md-btns">
        <Action wide quiet onClick={() => { void openParcel(date).then(() => go('/football/club', { view: 'tree' })); }}>See the tree</Action>
        <Next onNext={onNext} last={last} />
      </div>
    </>
  );
}

function PackTile({ n, date, onNext, last }: { n: number; date: string; onNext: () => void; last: boolean }) {
  return (
    <>
      <div className="md-tile col" style={{ '--ink': TILE.pack.ink, minHeight: 140, justifyContent: 'center', alignItems: 'center' } as React.CSSProperties}>
        <span className="md-big" style={{ color: TILE.pack.ink }}>{n}</span>
        <b style={{ flex: 'none' }}>{n === 1 ? 'pack is waiting' : 'packs are waiting'}</b>
      </div>
      <div className="md-btns">
        <Action wide onClick={() => { void openParcel(date).then(() => go('/football/album')); }}>See the album</Action>
        <Next quiet onNext={onNext} last={last} />
      </div>
    </>
  );
}

/** p3-night: the ground with its lights off. Only packs and results are held; the rest stays open. */
export function NightGround({ t, packs, sealAt }: { t: Tonight; packs: number; sealAt?: number }) {
  const held = (t.fixture && !t.morning.intl ? 1 : 0) + packs;
  return (
    <section className="md-in" aria-label="The ground at night">
      <div className="md-top"><span className="md-cap">Day closed{sealAt ? ` · ${clockAt(sealAt)}` : ''}</span></div>
      <svg className="md-ground" viewBox="0 0 336 190" role="img" aria-label="The ground at night with its lights off and one window lit">
        <g fill="none" stroke="#3a4460" strokeWidth="2.4" strokeLinejoin="round"><path d="M10 170h316M30 170v-50l60-24h156l60 24v50M90 96v74M246 96v74M60 108v-70M276 108v-70M50 38h20M266 38h20" /><path d="M120 170v-30h96v30" /></g>
        <rect x="150" y="118" width="14" height="12" fill="#f2c46d" /><circle cx="286" cy="26" r="12" fill="none" stroke="#93c3dc" strokeWidth="2" />
      </svg>
      <h1 className="md-h">The ground is shut for the night.</h1>
      <p style={{ margin: 0 }}>The line-up is set{t.opp ? <> for <NameLink kind="club" id={t.opp.id}>{t.opp.name}</NameLink></> : ''}. The result, any pack and whatever the scouts find wait for the morning.</p>
      <div className="md-tile" style={{ '--ink': '#3a4460', boxShadow: 'none' } as React.CSSProperties}>
        <span className="seal" style={{ color: '#8fa0c8', borderColor: '#3a4460' }}>{held}</span><b>{forTheMorning(held)}</b><span className="md-q">sealed</span>
      </div>
      <p className="md-q" style={{ margin: 0 }}>The league table, your squad and cup runs stay open. Only what is new is held.</p>
      <div className="md-nav">
        <button type="button" onClick={() => go('/football/league')}>The table</button>
        <button type="button" onClick={() => go('/football/club')}>Your squad</button>
      </div>
      <Action wide onClick={() => go('/football/cup')}>Play a cup run</Action>
    </section>
  );
}
