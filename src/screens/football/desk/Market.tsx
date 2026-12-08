// The loan market and the legacy talks view for saves before the Desk closes.
import { Action, Empty, Panel, Sect, type HowThisWorks } from '../../../ui/kit/Kit';
import { FootballHome } from '../FootballHome';
import { Bar, CORAL, GOLD, GREEN, MARKET_HOW, Note, PanelTop, TALK_HOW } from '../club/Bits';
import { opinionWord, OPINION_INK } from '../../../football/market/relations';
import { useMemo, useState, type CSSProperties } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import {
  PUSH_HIT, PUSH_MISS, REPLY_LABEL, SCOUT_SOFT, SCOUT_SORE, SPONSOR_HIT, SPONSOR_LABEL, SPONSOR_MISS, SPONSOR_OPEN,
  TALK_DEAL, TALK_OPEN, TALK_SHORT, TALK_WALKED,
} from '../../../football/content/desk';
import { clubById, tierName } from '../../../football/data/load';
import { leadTaken, studiedIn } from '../../../football/desk/jobs/leads';
import { on2b } from '../../../football/store/switch2b';
import { liveTalk, openSponsorOffers, optionsFor, sponsorTalk, takeBackable, talkBlocked, talkCtx, talkList, untilFor, type TalkCtx, type TalkView } from '../../../football/market/talks';
import type { Die, Effect } from '../../../football/desk/types';
import { speakers, voiceLine } from '../../../football/desk/words';
import { loanById, LOAN_TIER_NAME } from '../../../football/globe/loans';
import { coolingUntil, MOOD_MAX, MOOD_NAME, OPEN_DAYS, ratingShown, STUDY_CLOCK, ROUNDS, targetKnown, type Push, type Reply, type ReplyOption, type TalkRound } from '../../../football/market/market';
import { euros } from '../../../football/money';
import { hashSeed } from '../../../football/rng';
import { spendAt, takeBack, type DeskModel } from '../../../football/store/desk';
import { globeOf } from '../../../football/store/globe';
import { useTonight } from '../../../football/store/hooks';
import { loadMarketTalkView } from '../../../football/store/market';
import type { MarketView } from '../../../football/desk/types';
import type { Tier } from '../../../football/types';
import { go } from '../../../router';
import { AXIS_INK } from '../../../ui/inks';
import { ClubBadge } from '../world/Fog';
import { NameLink, openOnClick } from '../b12/NameLink';
import { UNATTACHED } from '../../../football/world/loans';
import { Board, LeadCard, SponsorMark, type Badge } from '../b12/club/Window';
import { CrestPlate } from '../b12/Parts';
import '../../../styles/matchday.css';
import '../../../styles/desk.css';
import '../../../styles/club.css';

const fill = (t: string, x: Record<string, string | number | undefined>) => t.replace(/\{(\w+)\}/g, (_, k) => String(x[k] ?? ''));
const pickOf = <T,>(xs: T[], ...seed: (string | number)[]) => xs[hashSeed('talk-line', ...seed.map(String)) % xs.length];
const MOOD_INK = ['#ff7a76', '#ffad6b', '#f2c46d', '#8fb3f0', '#8fdcb6'];
/** Odds in colour (w3-haggle): sure in gold, better than even in blue, long odds in grey. */
const oddsInk = (pct: number) => (pct >= 100 ? '#f2c46d' : pct >= 50 ? '#8fb3f0' : '#a9b0c4');

/** Every market page: one way back and the page's name in the header, the "?" with its rules. */
function Page({ title, back, to, params, help, children }: { title: string; back: string; to: string; params?: Record<string, string>; help?: HowThisWorks; children: React.ReactNode }) {
  return <FootballHome section="club" inner={{ title, back, to, params, help }}><div className="k-page">{children}</div></FootballHome>;
}
/** A market loan has one slot of its own. */
const MARKET_SLOTS = 1;
const MARKET = { title: 'The loan market', back: 'Deals', to: '/football/club', params: { view: 'deals' } };
const talksHref = (talk: string) => `#/football/club/talks?${new URLSearchParams({ talk })}`;

/** A target's crest: its club's, once its kit is known. */

/** /football/market */
export function MarketRoute() {
  const t = useTonight();
  const view = useLiveQuery(async () => (t ? loadMarketTalkView(t.save, t.date) : null), [t]);
  if (t === undefined || view === undefined) return null;
  if (!t || !view) return <Page {...MARKET}><Empty icon="deal" ink={GOLD} title="No market yet" line="Football starts once you found the club." /></Page>;
  return <MarketPage m={{ date: t.date, view }} stays={globeOf(t.save).loans} retired={on2b(t.save, t.date)}
    offers={view.market?.offers.length ? view.market.offers : openSponsorOffers(t.save, t.date)} />;
}

type Stay = ReturnType<typeof globeOf>['loans'][number];
const realClub = (id: string) => id !== UNATTACHED;
const clubKnown = (id: string) => { try { clubById(id); return true; } catch { return false; } };
const loanBadge = (club: string): Badge => (realClub(club) ? { kind: 'club', id: club } : { kind: 'free' });
export function MarketPage({ m, stays, retired, offers = m.view.market?.offers ?? [] }: {
  m: { date: string; view: TalkView }; stays: Stay[]; retired: boolean; offers?: MarketView['offers'];
}) {
  const v = m.view, mk = v.market;
  const leads = mk?.leads ?? [];
  const signing = leads.filter((l) => l.sign);
  const here = stays.filter((s) => s.market && s.until >= m.date);
  const live = liveTalk(v);
  const help = MARKET_HOW(MARKET_SLOTS, mk?.worldLoans?.days ?? OPEN_DAYS, ROUNDS, retired, Boolean(mk?.worldLoans));
  const board = <Board items={[
    { label: 'Club money', value: euros(mk?.budget ?? 0) },
    { label: 'Market slot', value: mk?.slot ? mk.slot.name : 'Free', under: mk?.slot ? `till ${untilWords(mk.slot.until)}` : undefined },
  ]} />;
  // How clubs feel about you: each real club on the list once, warmest first. A free agent or an academy prospect is no club.
  const clubs = [...new Map(leads.filter((l) => realClub(l.club)).map((l) => [l.club, l])).values()].sort((a, b) => b.opinion - a.opinion);
  if (!leads.length && !live && !offers.length) {
    return (
      <Page {...MARKET} help={help}>
        <div className="b12-mk">
          {board}
          <section className="b12-mk-empty">
            <h2>No loan leads</h2>
            <p>{mk?.worldLoans
              ? 'The loan manager refreshes the shortlist every seven days.'
              : 'The market keeps the loan targets your scouts found before their standing assignments began.'}</p>
          </section>
        </div>
      </Page>
    );
  }
  return (
    <Page {...MARKET} help={help}>
      <div className="b12-mk">
        {live && (live.kind === 'sign' || !(retired && mk?.slot)) && <a className="b12-mk-back" href={talksHref(live.talk)} onClick={openOnClick}>Back to talks with {live.who} · round {live.state.round} of {ROUNDS}</a>}
        {board}
        {leads.some((l) => !l.sign) && <h2 className="b12-mk-h">Players to borrow</h2>}
        <div className="b12-mk-list">
          {leads.filter((l) => !l.sign).map((l) => {
            const def = l.world ? undefined : loanById(l.loan);
            const target = l.world ?? def;
            if (!target) return null;
            const st = studiedIn(v, l.key);
            const r = def ? ratingShown(l.key, def.tier, st) : l.world?.shownRating;
            const c = talkCtx(v, l.key);
            const mine = stays.find((s) => s.key.startsWith(`market:${l.key}:`));
            const taken = leadTaken(v, l.key);
            const status = taken
              ? (mine ? (mine.from > m.date ? `Arrives ${untilWords(mine.from)}` : mine.until >= m.date ? `Here till ${untilWords(mine.until)}` : 'Gone home') : 'Signed: arrives after tonight')
              : c?.state.live ? `Talks: round ${c.state.round} of ${ROUNDS}`
              : c && coolingUntil(c.state) && m.date < coolingUntil(c.state)! ? `No calls till ${untilWords(coolingUntil(c.state)!)}`
              : undefined;
            const block = c ? (retired && mk?.slot ? `The market slot is taken until ${untilWords(mk.slot.until)}` : talkBlocked(v, c)) : 'Gone';
            const u = AXIS_INK[target.unit];
            const fee = c?.state.terms.kind === 'loan' ? c.state.terms.fee : undefined;
            const days = c?.state.terms.kind === 'loan' ? ` · ${c.state.terms.days} days` : '';
            const strip = (status || (!taken && block)) ? (
              <>{status && <b>{status}</b>}{!taken && block && <span>{block}</span>}</>
            ) : undefined;
            return (
              <LeadCard key={l.key} badge={loanBadge(l.club)} name={target.name}
                sub={<>{target.unit} · from {realClub(l.club) ? <NameLink kind="club" id={l.club}>{l.clubName}</NameLink> : l.clubName}{days}</>}
                fig={r ? r.lo === r.hi ? r.lo : `${r.lo} to ${r.hi}` : 'Unknown'} figWord="Rated"
                fee={fee !== undefined ? (fee === 0 ? 'Free loan' : `Fee about ${euros(fee)}`) : undefined}
                bar={def ? <div className="b12-mk-known"><Bar pct={targetKnown(st)} c={u} label={`You know ${targetKnown(st)}% of him`} /><span>You know {targetKnown(st)}% of him</span></div> : undefined}
                status={strip}
                extra={def ? `${st >= 1 ? `${def.trait.name}: ${def.trait.text} ` : ''}${LOAN_TIER_NAME[def.tier]}. ${def.style}.` : undefined}>
                {!taken && !block && <a className="b12-mk-go" href={talksHref(l.key)} onClick={openOnClick}>{c?.state.live ? 'Back to talks' : 'Open talks'}</a>}
              </LeadCard>
            );
          })}
        </div>
        {signing.length > 0 && (
          <>
            <h2 className="b12-mk-h">Sign for good</h2>
            <div className="b12-mk-list">
              {signing.map((l) => {
                const c = talkCtx(v, l.key);
                if (!c || c.state.terms.kind !== 'sign') return null;
                const block = talkBlocked(v, c);
                const u = l.world?.unit;
                const prospect = l.key.startsWith('academy:');
                return (
                  <LeadCard key={l.key} badge={prospect ? { kind: 'brabo' } : loanBadge(l.club)} name={c.name}
                    sub={<>{prospect ? 'Academy prospect' : realClub(l.club) ? <NameLink kind="club" id={l.club}>{l.clubName}</NameLink> : l.clubName} · {u}</>}
                    fig={euros(c.state.terms.fee)} figWord="Fee"
                    status={block ? <span>{block}</span> : undefined}>
                    {!block && <a className="b12-mk-go" href={talksHref(l.key)} onClick={openOnClick}>{c.state.live ? 'Back to talks' : 'Open signing talks'}</a>}
                  </LeadCard>
                );
              })}
            </div>
          </>
        )}
        {clubs.length > 0 && (
          <>
            <h2 className="b12-mk-h">How clubs feel about you</h2>
            <ul className="b12-mk-clubs">
              {clubs.map((l) => {
                const w = opinionWord(l.opinion);
                return (
                  <li key={l.club}>
                    <CrestPlate id={l.club} size={30} />
                    <span>{clubKnown(l.club) ? <NameLink kind="club" id={l.club}>{l.clubName}</NameLink> : l.clubName}</span>
                    <b style={{ color: OPINION_INK[w] }}>{w}</b>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {offers.length > 0 && (
          <>
            <h2 className="b12-mk-h">Sponsors waiting</h2>
            <ul className="b12-mk-sponsors">
              {offers.map((o) => (
                <li key={`${o.slot}:${o.brand}`}>
                  <a href={talksHref(sponsorTalk(o.slot, o.brand))} onClick={openOnClick}>
                    <SponsorMark brand={o.brand} size={46} />
                    <span className="b12-mk-sp-t"><b>{o.brand}</b><span>{o.slot}</span></span>
                    <span className="b12-mk-sp-m"><b>{euros(o.perSeason)}</b><span>a season for {o.seasons} {o.seasons === 1 ? 'season' : 'seasons'}</span></span>
                    <span className="b12-mk-sp-go">Open talks</span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="b12-mk-notes">
          <Note>Existing market loans have a slot of their own. Your own players are your habits, never bought or sold.</Note>
          {here.some((s) => s.world) && <Note>The loan player mentors a teammate in his unit on each day that teammate’s habit is done.</Note>}
          {here.some((s) => !s.world) && <Note>A market loan plays on days its unit’s habit is logged, taking the lowest starter’s place, and the unit’s youngsters grow half as fast again.</Note>}
        </div>
      </div>
    </Page>
  );
}
const untilWords = (d: string) => untilFor(d, 0);

/** The legacy round for a save before tapped talks. */
export function TalkPage({ m, talk }: { m: DeskModel; talk: string }) {
  const c = talk ? talkCtx(m.view, talk) : liveTalk(m.view);
  if (!c) {
    const list = talkList(m.view);
    return (
      <Page title="Talks" back="Market" to="/football/market" help={TALK_HOW(ROUNDS)}>
        {list.length ? (
          <>
            <h2 className="kd-q">Who do you talk to?</h2>
            <div className="kb-rows">
              {list.map((x) => (
                <Panel key={x.talk} ink={GOLD} onClick={() => go('/football/club/talks', { talk: x.talk }, { replace: true })}>
                  <b>{x.name}, {x.who}</b>
                  <span className="k-q">{talkBlocked(m.view, x) ?? (x.state.live ? `Round ${x.state.round} of ${ROUNDS}` : 'Open talks')}</span>
                </Panel>
              ))}
            </div>
          </>
        ) : (
          <Empty icon="deal" ink={GOLD} title="No one to talk to yet" line="The market keeps the loan targets your scouts already found." />
        )}
      </Page>
    );
  }
  return <Talk key={c.talk} m={m} c={c} />;
}

interface Said { round: TalkRound; die: Die }
function Talk({ m, c }: { m: DeskModel; c: TalkCtx }) {
  const best = useMemo(() => [...m.left].sort((a, b) => b.value - a.value)[0], [m.left]);
  const [pick, setHeld] = useState<Die | undefined>(best);
  // A die spent on the last round leaves the tray: hold the best one left instead.
  const held = m.left.find((d) => d.axis === pick?.axis) ?? best;
  const [reply, setReply] = useState<Reply | undefined>();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | undefined>();
  const [err, setErr] = useState<string | undefined>();
  const v = m.view, s = c.state, loan = c.loan ? loanById(c.loan) : undefined;
  const unit = loan?.unit ?? 'Pace';
  const words = { player: c.name, club: c.who, brand: c.who, unit, division: tierName((v.market?.ownTier ?? 6) as Tier), days: s.terms.kind === 'loan' ? s.terms.days : '', until: untilFor(m.date, OPEN_DAYS + 3) };
  const blocked = m.shut ? 'The desk is closed for the night' : talkBlocked(v, c);
  const opts: ReplyOption[] = held ? optionsFor(v, c, held) : [];
  const chosen = opts.find((o) => o.reply === reply);
  const voices = held ? speakers(held, m.dice).map((a) => m.dice.find((d) => d.axis === a)!).map((d, i) => ({ d, line: voiceLine('negotiate', d, i) })) : [];

  const spend = async () => {
    if (!held || !reply) return;
    setBusy(true);
    try {
      const e = await spendAt(m.date, held, 'negotiate', `${c.talk}|${reply}`);
      if (e) { setErr(e === 'shut' ? 'The day is closed: the dice became research.' : 'That reply can’t be made now.'); return; }
      const save = await db.fbSave.get('save');
      const sp = save?.desk?.spends.find((x) => x.id === `${m.date}:${held.axis}`);
      const round = sp?.effects.find((x: Effect): x is TalkRound => x.kind === 'talk');
      if (round) setSaid({ round, die: held });
      setReply(undefined);
    } finally { setBusy(false); }
  };

  // Their line: the reaction to your last reply, or their opening.
  const lastRound = m.desk.spends.filter((x) => !m.desk.backs?.includes(x.id)).flatMap((x) => x.effects.flatMap((e) => (e.kind === 'talk' ? [{ id: x.id, e }] : []))).pop();
  const back = lastRound && lastRound.e.talk === c.talk && takeBackable(m.desk, v.perks) === lastRound.id ? lastRound.id : undefined;
  const reaction = said ? lineAfter(said.round, c, words) : c.kind === 'sponsor' ? fill(SPONSOR_OPEN, words) : fill(pickOf(TALK_OPEN, c.talk, s.n), words);
  if (said?.round.end) return <TalkEnd c={c} round={said.round} line={reaction} />;
  const facts = c.kind === 'loan' && loan ? [`${loan.unit}`, (() => { const r = ratingShown(c.talk, loan.tier, c.studied); return r.lo === r.hi ? `rated ${r.lo}` : `rated ${r.lo} to ${r.hi}`; })(), `known ${targetKnown(c.studied)}%`] : [`a ${v.market?.offers.find((o) => `sp:${o.slot}:${o.brand}` === c.talk)?.slot ?? ''} deal`];
  const mood = MOOD_INK[s.mood];
  return (
    <Page title={`Round ${s.round} of ${ROUNDS}`} back="Market" to="/football/market" help={TALK_HOW(ROUNDS)}>
      <div className="km-who">
        {c.kind === 'loan' && c.club && c.club !== UNATTACHED && clubKnown(c.club) ? <ClubBadge id={c.club} size={44} /> : <span className="mk-sil" aria-hidden="true" />}
        <span style={{ flex: 1, minWidth: 0 }}><b className="nm">{c.name}</b><br /><span className="k-q">{c.kind === 'loan' ? (c.club && c.club !== UNATTACHED ? <>from <NameLink kind="club" id={c.club}>{c.who}</NameLink> · </> : `from ${c.who} · `) : 'Sponsor talks · '}{facts.join(' · ')}</span></span>
      </div>
      {said && <Panel ink={said.round.hit ? GREEN : CORAL} flat><b style={{ color: said.round.hit ? GREEN : CORAL }}>{said.round.hit ? 'It came off' : 'No luck'} ({said.round.pct}%).</b></Panel>}
      {back && <button type="button" className="k-back" onClick={() => void takeBack(back).then((ok) => { if (ok) setSaid(undefined); })}>Take that reply back · once a talk</button>}
      <Panel ink={mood}>
        <p className="km-say">{reaction}</p>
        <div className="k-row"><span className="k-q">Their mood</span><b style={{ color: mood }}>{MOOD_NAME[s.mood]}</b></div>
        <div className="km-mood" style={{ ['--n' as string]: MOOD_MAX }} role="img" aria-label={`Mood ${s.mood} of ${MOOD_MAX}`}>{Array.from({ length: MOOD_MAX }, (_, i) => <i key={i} className={i < s.mood ? 'on' : ''} style={{ '--ink': mood } as CSSProperties} />)}</div>
        <span><span className="k-q">On the table:</span> {termsText(s.terms, c.name)}</span>
      </Panel>
      {blocked && <Panel ink={CORAL} flat><span>{blocked}.</span></Panel>}
      <Sect>Your dice</Sect>
      <TalkTray dice={m.dice} left={m.left} held={held} onPick={setHeld} />
      {voices.map(({ d, line }) => line && <p key={d.axis} className="kd-say"><b style={{ color: AXIS_INK[d.axis] }}>{d.axis.toUpperCase()}</b> — {line}</p>)}
      <Sect>{s.round === ROUNDS ? 'Your reply · last round' : 'Your reply'}</Sect>
      {!held && <Note>{m.left.length ? 'Pick up a die: each round takes one.' : 'Every die is spent today. Talks wait; they never expire.'}</Note>}
      <div className="kb-rows" role="group" aria-label="Your reply">
        {opts.map((o) => (
          <button key={o.reply} type="button" className="k-panel k-tap kd-target km-opt" disabled={!o.ok || Boolean(blocked)} aria-pressed={reply === o.reply} onClick={() => setReply(o.reply)} style={{ '--ink': oddsInk(o.pct) } as CSSProperties}>
            <span className="k-row" style={{ alignItems: 'flex-start', gap: 10 }}>
              <span style={{ flex: 1, minWidth: 0 }}><b>{label(o.reply, c, words, o)}</b><br /><span className="k-q">{optionLine(o, c, unit)}{scoutHint(o.reply, c, words)}</span></span>
              <b className="k-num" style={{ color: oddsInk(o.pct) }}>{o.reply === 'agree' ? 'Sure' : `${o.pct}%`}</b>
            </span>
          </button>
        ))}
      </div>
      {s.round === ROUNDS && <Note>Last round: whatever happens, the deal is done on what’s agreed (if the club’s money covers it).</Note>}
      {chosen && chosen.edges.length > 0 && <Note>{chosen.edges.map((e) => `${e.why} ${e.d > 0 ? '+' : '−'}${Math.abs(e.d)}`).join(' · ')}. The odds shown are the odds used.</Note>}
      {err && <Note>{err}</Note>}
      <Action wide disabled={!held || !reply || busy || Boolean(blocked)} onClick={() => void spend()}>
        {held ? (reply ? `Spend the ${held.value}: ${reply === 'agree' ? 'shake on it' : 'push'}` : 'Pick a reply') : 'Pick up a die'}
      </Action>
    </Page>
  );
}

/** What the scout's study found, under the reply it bears on (w3-haggle: "Your scout says they need him gone till the 22nd"). */
function scoutHint(r: Reply, c: TalkCtx, words: Record<string, string | number>): string {
  if (c.kind !== 'loan' || !c.secrets || c.studied < STUDY_CLOCK || r === 'agree') return '';
  if (c.secrets.soft === r) return ` ${fill(SCOUT_SOFT[r], words)}`;
  if (c.secrets.sore === r) return ` ${fill(SCOUT_SORE[r], words)}`;
  return '';
}

function TalkTray({ dice, left, held, onPick }: { dice: Die[]; left: Die[]; held?: Die; onPick: (d: Die) => void }) {
  if (!dice.length) return <Note>No dice today.</Note>;
  return (
    <div className="kd-tray" role="group" aria-label="Your dice">
      {dice.map((d) => {
        const free = left.some((x) => x.axis === d.axis);
        return <button key={d.axis} type="button" className={`kd-die${free ? '' : ' spent'}`} style={{ '--ink': AXIS_INK[d.axis] } as CSSProperties} disabled={!free} aria-pressed={held?.axis === d.axis} aria-label={`${d.axis} ${d.value}${free ? '' : ', spent'}: ${d.reason}`} onClick={() => onPick(d)}>{d.value}</button>;
      })}
    </div>
  );
}

function TalkEnd({ c, round, line }: { c: TalkCtx; round: TalkRound; line: string }) {
  const t = round.terms;
  const head = round.end === 'deal' ? (c.kind === 'loan' ? `${c.name} signs` : `${c.who} signs`) : round.end === 'walked' ? 'They walked out' : 'No deal';
  const ok = round.end === 'deal';
  return (
    <Page title="Talks over" back="Market" to="/football/market" help={TALK_HOW(ROUNDS)}>
      <h2 className="k-title" style={{ color: ok ? GREEN : CORAL }}>{head}</h2>
      {line && <Panel ink={ok ? GREEN : CORAL}><p className="km-say">{line}</p></Panel>}
      {ok && <Panel ink={GOLD}><PanelTop name="Agreed" c={GOLD} /><span>{termsText(t, c.name)}</span></Panel>}
      <Note>
        {ok ? (c.kind === 'loan' ? 'The fee leaves the club’s money when tonight plays; the loan arrives the next morning.' : 'Signed when tonight plays.')
          : round.end === 'walked' ? `They won’t take a call for a week. ${c.kind === 'loan' ? 'Their opinion of Brabo dips a little.' : ''}` : TALK_SHORT}
      </Note>
      <Action wide onClick={() => go('/football/market', undefined, { replace: true })}>The market</Action>
    </Page>
  );
}

function termsText(t: TalkRound['terms'], name: string): string {
  if (t.kind === 'loan') return `${t.days} days · ${euros(t.fee)} · ${t.promise ? `${name} starts every match` : 'no promise of minutes'}`;
  if (t.kind === 'sign') return `${euros(t.fee)} transfer fee`;
  return `${euros(t.perSeason)} a season · ${t.seasons} ${t.seasons === 1 ? 'season' : 'seasons'}${t.bonus ? ` · ${euros(t.bonus)} on signing` : ''}`;
}
function label(r: Reply, c: TalkCtx, words: Record<string, string | number>, o: ReplyOption): string {
  if (c.kind === 'sponsor') return SPONSOR_LABEL[r as keyof typeof SPONSOR_LABEL];
  const days = o.terms.kind === 'loan' ? o.terms.days : '';
  const text = r === 'agree' && o.terms.kind === 'loan' && !o.terms.promise ? 'Agree to their terms' : REPLY_LABEL[r as keyof typeof REPLY_LABEL];
  return fill(text, { ...words, days });
}
function optionLine(o: ReplyOption, c: TalkCtx, unit: string): string {
  const t = c.state.terms, n = o.terms, refused = o.reply !== 'agree' && (c.state.fails[o.reply as Push] ?? 0) > 0 ? ' They refused this before.' : '';
  if (o.reply === 'agree') {
    if (!o.ok) return 'The club’s money doesn’t cover the fee yet.';
    if (n.kind === 'loan') return `Deal done: ${n.days} days, ${euros(n.fee)}. ${n.promise ? `A day without ${unit} logged breaks the promise.` : `Plays when your ${unit} is logged.`}`;
    if (n.kind === 'sign') return `Sign for ${euros(n.fee)}.`;
    return `Signed: ${euros(n.perSeason)} a season for ${n.seasons}.`;
  }
  if (t.kind === 'loan' && n.kind === 'loan') {
    if (o.reply === 'fee') return `${euros(n.fee)} instead of ${euros(t.fee)}.${refused}`;
    if (o.reply === 'days') return `${n.days} days instead of ${t.days}.${refused}`;
    return `Plays when your ${unit} is logged, with no promise to keep.${refused}`;
  }
  if (t.kind === 'sponsor' && n.kind === 'sponsor') {
    if (o.reply === 'more') return `${euros(n.perSeason)} a season instead of ${euros(t.perSeason)}.${refused}`;
    if (o.reply === 'longer') return `${n.seasons} seasons instead of ${t.seasons}.${refused}`;
    return `${euros(n.bonus)} on signing.${refused}`;
  }
  return '';
}
function lineAfter(r: TalkRound, c: TalkCtx, words: Record<string, string | number>): string {
  if (r.end === 'walked') return pickOf(TALK_WALKED, c.talk, r.n);
  if (r.end === 'deal' && r.reply === 'agree') return fill(pickOf(TALK_DEAL, c.talk, r.n), words);
  if (r.reply === 'agree' || r.reply === 'walk') return '';
  const days = r.terms.kind === 'loan' ? r.terms.days : '';
  if (c.kind === 'sponsor') return (r.hit ? SPONSOR_HIT : SPONSOR_MISS)[r.reply as keyof typeof SPONSOR_HIT];
  const pool = (r.hit ? PUSH_HIT : PUSH_MISS)[r.reply as keyof typeof PUSH_HIT];
  const said = fill(pickOf(pool, c.talk, r.n, r.round), { ...words, days });
  return r.end === 'deal' ? `${said} ${fill(pickOf(TALK_DEAL, c.talk, r.n), words)}` : r.end === 'short' ? `${said} ${TALK_SHORT}` : said;
}
