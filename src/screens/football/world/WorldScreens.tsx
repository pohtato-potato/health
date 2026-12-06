// Football engine 2, layer 4: the world (spec §9.3–9.5, §10, §16; rounds seven to nine as pinned).
// Loans from packs, sleep-style trials and the academy, international duty, and the morning on Tonight.
// The aurora look with glowing outlines; words in Atkinson Hyperlegible Next, numbers and titles in Fraunces.
import { LoanOutControls } from '../players/LoanOutControls';
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { go } from '../../../router';
import { loadHealth } from '../../../football/store/gather';
import { on3a } from '../../../football/store/switch3a';
import { letTrialistGo, seeFarewell, seeLoan, seeTrials, tieToOwnHabit, tieTrialist, useWorld, type BreakView, type Morning } from '../../../football/store/globeActions';
import { linkOptions, PROMOTE_GROWTH, type YouthLink } from '../../../football/players/youth';
import { loanById, LOAN_DAYS, LOAN_MENTOR, LOAN_TIER_NAME } from '../../../football/globe/loans';
import { loanSvg } from '../../../football/globe/art';
import { STYLE_WORDS } from '../../../football/globe/trials';
import { BREAK_DAYS, DUTY_ATTR, DUTY_NEEDS, DUTY_STORY_DAYS } from '../../../football/globe/duty';
import { fromName, nationName } from '../../../football/globe/nations';
import { UNIT_HABIT } from '../../../football/globe/scout';
import { UNIT_COLOUR } from '../../../football/players/eleven';
import { artForExercise, artForHabit } from '../../../football/players/art';
import { PlayerCard } from '../players/Card';
import { loanPainting, loanScene } from '../../../football/art/cardArt';
import { rarityClass } from '../../../football/players/cards';
import { Painting } from '../../../ui/Painting';
import type { LoanDef, Unit } from '../../../football/content/types';
import type { FbSquadRow } from '../../../football/store/tables';
import type { LoanStay } from '../../../football/globe/types';
import { GlassCard, SimpleBack, Viewable, type CardView } from '../../../ui/CardViewer';
import { Back, TreePage } from '../tree/TreeScreens';
import type { IconName } from '../../../ui/Icon';
import type { Family } from '../../../ui/kit/families';
import { Action, Empty, Hero, Panel, Sect } from '../../../ui/kit/Kit';
import { ACADEMY_NIGHTLY, ACADEMY_PROMOTION, Bar, Note, PanelTop } from '../club/Bits';
import '../../../styles/club.css';

const col = (c: string) => ({ ['--c' as string]: c }) as CSSProperties;
const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const TIER_COLOUR: Record<LoanDef['tier'], string> = { gold: '#ffd56a', prism: '#c4abff', icon: '#ffa25c' };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A loan full screen: the drawing on glass in its tier's colour; name, tier, unit and signature move on the back. */
export function loanView(loan: LoanDef, extra?: string): CardView {
  return {
    face: <LoanCard loan={loan} size={220} fill />,
    back: <SimpleBack kicker={`${LOAN_TIER_NAME[loan.tier]} · ${loan.unit}`} title={loan.name} lines={[`${loan.trait.name}: ${loan.trait.text}`, loan.style, extra]} />,
    label: `${loan.name}, ${LOAN_TIER_NAME[loan.tier]} loan`,
  };
}

/** The loan's drawing: a pose, kit colours and a shirt number; the face is line-art shading only. */
export function LoanArt({ loan, size = 120 }: { loan: LoanDef; size?: number }) {
  return <span className="fbg-art" dangerouslySetInnerHTML={{ __html: loanSvg(loan, size) }} />;
}

/** A loan as a card: its painting in its tier's frame, the shirt number and the "Loan" pill, scaled to its own width (`fill` leaves the width to the viewer). With no
 *  painting it is the old drawing (on glass at the viewer's size). */
export function LoanCard({ loan, size = 120, fill }: { loan: LoanDef; size?: number; fill?: boolean }) {
  const paint = loanPainting(loan.id);
  if (!paint) return size >= 220 ? <GlassCard ink={TIER_COLOUR[loan.tier]} tier={loan.tier}><LoanArt loan={loan} size={size} /></GlassCard> : <LoanArt loan={loan} size={size} />;
  return (
    <div className={`k6 ${rarityClass(loan.tier)} cp-paint cp-t-${loan.tier} cp-loan`} style={fill ? undefined : { width: size }} role="img" aria-label={`${loan.name}, ${LOAN_TIER_NAME[loan.tier]} loan`}>
      <div className="k6in">
        <Painting id={paint} className="cp-img" />
        <b className="cp-num">{loan.drawing.number}</b>
        {fill && <span className="cp-lp">Loan · {LOAN_DAYS} days</span>}
      </div>
    </div>
  );
}

/** The world's four pages as doors on Club, each with its family (ledger O40) and one live line. */
export function useWorldDoors(): { to: string; label: string; sub: string; icon: IconName; family: Family; count?: string }[] | undefined {
  const w = useWorld();
  if (!w) return undefined;
  return [
    { to: '/football/loans', label: 'Loans', sub: w.here.length ? `${plural(w.here.length, 'player')} here` : 'From packs', icon: 'deal', family: 'money' },
    { to: '/football/trials', label: 'Trials', sub: STYLE_WORDS[w.week.style].name, icon: 'scope', family: 'people', count: w.trials.length ? `${w.trials.length} on trial` : undefined },
    { to: '/football/academy', label: 'Academy', sub: `${w.academyUsed} of ${w.rules.academy}`, icon: 'book', family: 'people' },
    { to: '/football/duty', label: 'Duty', sub: w.intl ? `Day ${w.intl.day} of ${BREAK_DAYS}` : 'Two a season', icon: 'map', family: 'people' },
  ];
}

/** Board 16's arrival and farewell scene for an icon loan: the painting full width under the shade, the kicker on top, the name and the line below. */
export function LoanScene({ unit, when, kicker, name, line }: { unit: Unit; when: 'arrive' | 'bye'; kicker: string; name: string; line: string }) {
  const paint = loanScene(unit, when);
  if (!paint) return null;
  return (
    <section className="cp-scene" aria-label={`${name}: ${kicker}`}>
      <Painting id={paint} className="cp-scene-img" eager />
      <i className="cp-scene-shade" aria-hidden="true" />
      <p className="cp-scene-kick">{kicker}</p>
      <div className="cp-scene-bot"><b className="cp-scene-name">{name}</b><p className="cp-scene-line">{line}</p></div>
    </section>
  );
}

/** A loan's arrival (round seven): "On loan · 7 days", the drawing, the line, the chips. */
export function LoanMoment({ k }: { k: string }) {
  const w = useWorld();
  if (!w) return null;
  const st = [...w.here, ...w.g.loans].find((s) => s.key === k);
  const done = () => { void seeLoan(k).then(() => go('/football', undefined, { replace: true })); };
  if (st?.world) return (
    <TreePage>
      <Back to="/football/loans" label="Loans" />
      <StayCard st={st} left={w.here.find((s) => s.key === k)?.left} />
      <button type="button" className="fbt-btn gold wide" onClick={done}>Carry on</button>
    </TreePage>
  );
  const def = st ? loanById(st.loan) : undefined;
  if (!st || !def) return <TreePage><Back to="/football/loans" label="Loans" /><p className="fbt-line">That loan isn't at the club.</p></TreePage>;
  const days = Math.round((Date.parse(`${st.until}T12:00:00Z`) - Date.parse(`${st.from}T12:00:00Z`)) / 86400000) + 1;
  return <LoanMomentView def={def} days={days} done={done} />;
}

/** The arrival page itself: an icon loan with an arrival scene opens on it, the rest on the card. */
export function LoanMomentView({ def, days, done }: { def: LoanDef; days: number; done: () => void }) {
  const scene = def.tier === 'icon' && loanScene(def.unit, 'arrive') ? <LoanScene unit={def.unit} when="arrive" kicker={`On loan · ${def.unit}`} name={def.name} line={def.arrival} /> : null;
  return (
    <div className="fbg-moment loan" style={col(TIER_COLOUR[def.tier])}>
      {scene}
      {!scene && <i className="fbg-ray" aria-hidden="true" />}
      {!scene && <p className="fbt-lb c">On loan · {days} days</p>}
      {!scene && <Viewable view={() => loanView(def, def.arrival)} className="fbg-sil"><LoanCard loan={def} size={150} /></Viewable>}
      {!scene && <h1 className="fbt-t1 c">{def.name}</h1>}
      {!scene && <p className="fbg-say c">{def.arrival}</p>}
      <p className="fbt-line c">Joins {def.unit}. Plays only on days you log {UNIT_HABIT[def.unit]}, in place of the lowest-rated starter there, who rests. While {def.name.split(' ').slice(-1)[0]} is here the {def.unit} youngsters grow half as fast again.</p>
      <div className="fbg-chips">
        <span className="fbg-chip" style={col(TIER_COLOUR[def.tier])}>{LOAN_TIER_NAME[def.tier]}</span>
        <span className="fbg-chip" style={col(UNIT_COLOUR[def.unit])}>{def.unit}</span>
        <span className="fbg-chip" style={col('#ffe27a')}>Mentor ×{LOAN_MENTOR}</span>
      </div>
      <section className="fbt-card" style={col(UNIT_COLOUR[def.unit])}>
        <span className="fbt-lb">Signature move</span>
        <b className="fbt-t2">{def.trait.name}</b>
        <span>{def.trait.text}</span>
        <small className="fbg-q">{def.style}</small>
      </section>
      <button type="button" className="fbt-btn gold wide" onClick={done}>Carry on</button>
    </div>
  );
}

/** An icon loan's farewell: "Seven days, done", the name and the farewell line, then Carry on. */
export function LoanFarewell({ k }: { k: string }) {
  const w = useWorld();
  if (!w) return null;
  const st = w.g.loans.find((s) => s.key === k);
  const def = st ? loanById(st.loan) : undefined;
  if (!st || !def) return <TreePage><Back to="/football/loans" label="Loans" /><p className="fbt-line">That loan isn't at the club.</p></TreePage>;
  const done = () => { void seeFarewell(k).then(() => go('/football', undefined, { replace: true })); };
  return <LoanFarewellView def={def} done={done} />;
}

export function LoanFarewellView({ def, done }: { def: LoanDef; done: () => void }) {
  return (
    <div className="fbg-moment loan" style={col(TIER_COLOUR[def.tier])}>
      <LoanScene unit={def.unit} when="bye" kicker="Seven days, done" name={def.name} line={def.farewell} />
      {!loanScene(def.unit, 'bye') && (
        <>
          <p className="fbt-lb c">Seven days, done</p>
          <h1 className="fbt-t1 c">{def.name}</h1>
          <p className="fbg-say c">{def.farewell}</p>
        </>
      )}
      <button type="button" className="fbt-btn gold wide" onClick={done}>Carry on</button>
    </div>
  );
}

function StayCard({ st, left, past }: { st: LoanStay; left?: number; past?: boolean }) {
  if (st.world) return (
    <div className="k-col">
      <b>{st.world.name}</b>
      <span className="k-q">{st.unit}{past ? ` · Left ${fmtDate(st.until)}` : left === 1 ? ' · Last day today' : left !== undefined ? ` · ${left} days left` : ''}</span>
      {st.world.menteeName && <span className="k-q">Mentor to {st.world.menteeName} · {plural(st.world.done.length, 'day')} done</span>}
    </div>
  );
  const def = loanById(st.loan);
  if (!def) return null;
  const c = TIER_COLOUR[def.tier];
  return (
    <div className="kw-loan">
      <Viewable view={() => loanView(def, past ? `“${def.farewell}”` : undefined)}><LoanCard loan={def} size={72} /></Viewable>
      <span className="k-col" style={{ gap: 2, minWidth: 0 }}>
        <span className="k-q">{LOAN_TIER_NAME[def.tier]} · {def.unit}</span>
        <b style={{ color: c, fontSize: 17 }}>{def.name}</b>
        <span>{plural(st.apps.length, 'game')}{st.goals ? ` · ${plural(st.goals, 'goal')}` : ''}{past ? ` · left ${fmtDate(st.until)}` : left != null ? ` · ${left === 1 ? 'last day today' : `${left} days left`}` : ''}</span>
        <span className="k-q">{def.trait.name}: {def.trait.text}</span>
        {past && <span className="k-q">“{def.farewell}”</span>}
      </span>
    </div>
  );
}

export function LoansPage() {
  const w = useWorld();
  if (!w) return null;
  const world = on3a(w.save, w.today);
  return (
    <div className="k-page">
      <div className="kb-lead">
        <Hero value={w.here.length} ink="#c4abff" label={`of ${w.rules.loan.slots} at the club`} />
        <span className="k-r k-q">{w.rules.loan.days} days each</span>
      </div>
      {w.here.length === 0 && <Empty icon="deal" ink="#c4abff" title="Nobody on loan right now" line={world ? 'The loan manager’s shortlist is in the market.' : 'Loans come from packs. The next one arrives when a pack brings one.'} />}
      {world && <Action quiet wide onClick={() => go('/football/market')}>Open the market</Action>}
      <div className="kb-rows">
        {w.here.map((st) => {
          const d = loanById(st.loan);
          return (
            <Panel key={st.key} ink={d ? TIER_COLOUR[d.tier] : undefined} onClick={() => go('/football/loan', { key: st.key })} label={`${st.world?.name ?? d?.name}: open the arrival`}>
              <StayCard st={st} left={st.left} />
            </Panel>
          );
        })}
      </div>
      {world
        ? <Note>Each world loan mentors a teammate. Log that teammate’s habit on five days of the stay for a breakthrough.</Note>
        : <Note>Each loan stays {w.rules.loan.days} days in its unit and takes the lowest starter's place on days you log that unit's habit; that player sits and rests. One at a time{w.rules.loan.slots > 1 ? ` per slot (${w.rules.loan.slots} slots)` : ''}.</Note>}
      {w.waiting.length > 0 && (
        <>
          <Sect>Waiting to come</Sect>
          <div className="kb-rows">
            {w.waiting.map((q) => { const d = loanById(q.loan); return d ? <Panel key={q.key} ink={TIER_COLOUR[d.tier]}><PanelTop name={d.name} c={TIER_COLOUR[d.tier]} right={fmtDate(q.on)} /><span className="k-q">{LOAN_TIER_NAME[d.tier]} · {d.unit} · opened {fmtDate(q.on)}</span></Panel> : null; })}
          </div>
          <Note>They come as soon as a slot is free, in the order you opened them.</Note>
        </>
      )}
      {w.past.length > 0 && (
        <>
          <Sect>Been and gone</Sect>
          <div className="kb-rows">
            {w.past.slice(0, 12).map((st) => { const d = loanById(st.loan); return <Panel key={st.key} ink={d ? TIER_COLOUR[d.tier] : undefined}><StayCard st={st} past /></Panel>; })}
          </div>
        </>
      )}
      {!world && <Note>Real footballers, for this club only: no club badges, and nothing said about them beyond how they play. Icon loans are retired greats.</Note>}
    </div>
  );
}

function Moon({ stars = 16 }: { stars?: number }) {
  return (
    // Stars stay in a band at the top right, clear of the words.
    <span className="fbg-sky" aria-hidden="true">
      <span className="fbg-moon" />
      {Array.from({ length: stars }, (_, i) => <i key={i} className="fbg-star" style={{ left: `${30 + ((i * 37) % 66)}%`, top: `${8 + ((i * 23) % 9) * 9}px`, animationDelay: `-${i % 5}s` }} />)}
    </span>
  );
}

const STARS = (n: number) => <span className="kb-stars" aria-label={`${n} stars`}>{'★'.repeat(n)}</span>;

/** Trials (round seven): the week's sleep style, who came, and a tie for each. */
export function TrialsPage() {
  const w = useWorld();
  const last = w?.g.trials[w.g.trials.length - 1];
  useEffect(() => { if (last && w?.trials.length) void seeTrials(last.on); }, [last?.on, w?.trials.length]);
  if (!w) return null;
  const s = STYLE_WORDS[w.week.style];
  const hrs = Math.floor(w.week.hours), mins = Math.round((w.week.hours - hrs) * 60);
  // Everyone the last trial day brought, still waiting first, then what became of the rest.
  const lastCame = (last?.came ?? []).map((id) => w.squad.find((y) => y.id === id)).filter((y): y is FbSquadRow => !!y && y.status !== 'trial');
  const came = [...w.trials, ...lastCame];
  return (
    <div className="k-page">
      <div className="kb-lead kw-night">
        <Moon />
        <Hero value={w.trials.length} ink="#ffe27a" label={w.trials.length === 1 ? 'on trial now' : 'on trial now'} />
        <span className="k-r k-q">{last ? `came on ${new Date(`${last.on}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}` : 'Sunday mornings'}</span>
      </div>
      <Panel ink="#93c3dc">
        <PanelTop name={`Your week's sleep: ${s.name}`} c="#93c3dc" />
        <span>{w.week.nights >= 3 ? `${w.week.kept} of ${w.week.nights} bedtimes kept · ${hrs} h ${String(mins).padStart(2, '0')} average` : 'Fewer than three nights logged this week: anyone might come.'}</span>
      </Panel>
      {w.trials.length === 0 && <Note>Nobody waiting. The next trial day brings {w.rules.trials.size === 1 ? 'one' : w.rules.trials.size} new {w.rules.trials.size === 1 ? 'face' : 'faces'}, drawn by this week's sleep.</Note>}
      <div className="t23-list">
        {came.map((y) => <TrialCard key={y.id} y={y} lead={y.id === w.trials[0]?.id} />)}
      </div>
      <Note>Trials are held on Sunday mornings{w.rules.trials.extraDay ? ' and Wednesdays' : ''}. Early, regular sleep draws steady defenders. Long nights draw prospects. Short but rested nights draw quick wingers.</Note>
      <Note>A trialist waits {w.rules.trials.hold} days to be tied to a habit; then they go home, no harm done. The academy holds {w.rules.academy}.</Note>
    </div>
  );
}
const youthArt = (y: FbSquadRow) => (y.exercise ? artForExercise(y.what, y.what) : artForHabit(y.what));
/** A youngster as their card (board 23, c23-trials/c23-academy): a bronze card with no step yet, tilted and floating,
 * beside the name, stars and what comes next. */
function YouthCard({ y, gone, children }: { y: FbSquadRow; gone?: boolean; children: ReactNode }) {
  return (
    <div className={`t23pl${gone ? ' gone' : ''}`} style={{ '--c': UNIT_COLOUR[y.axis as Unit] } as CSSProperties}>
      <span className="cw"><PlayerCard card={{ tier: 'bronze', step: 0 }} art={youthArt(y)} seed={y.id} label={`${y.name}, a youngster's card`} noView /></span>
      <span className="bd"><b className="nm">{y.name}</b>{STARS(y.potential)}{children}</span>
    </div>
  );
}
/** One trialist from the last trial day, and what became of them. */
export function TrialCard({ y, lead }: { y: FbSquadRow; lead?: boolean }) {
  const tag = y.status === 'trial' ? (y.trialUntil ? `Waits until ${fmtDate(y.trialUntil)}` : 'Waiting')
    : y.status === 'growing' ? 'Tied to a habit · at the academy'
      : y.status === 'promoted' ? 'Joined the squad'
        : `Went home${y.leftOn ? ` ${fmtDate(y.leftOn)}` : ''}`;
  return (
    <YouthCard y={y} gone={y.status === 'left'}>
      <span className="ln">{y.axis} · {y.what}{y.nation ? ` · from ${nationName(y.nation)}` : ''}</span>
      <span className={`tg ${y.status}`}>{tag}</span>
      {y.status === 'trial' && <Action quiet={!lead} onClick={() => go('/football/tie', { id: y.id })}>Tie to a habit</Action>}
    </YouthCard>
  );
}

/** Tie a trialist to a real habit (round seven; O42 finding 35): the habit he came suggesting, which joins the checklist, or any habit already kept. */
export function TiePage({ id }: { id: string }) {
  const w = useWorld();
  const opts = useLiveQuery(async () => {
    if (!w) return undefined;
    const y = w.squad.find((x) => x.id === id);
    if (!y) return [];
    return linkOptions(await loadHealth(), y, w.squad.filter((x) => x.status === 'growing'), y.id.match(/(\d{4}-\d{2}-\d{2})$/)?.[1] ?? w.today);
  }, [w?.squad.map((x) => `${x.id}:${x.status}:${x.link?.id ?? ''}`).join(','), id]);
  if (!w) return null;
  const y = w.squad.find((x) => x.id === id);
  if (!y || y.status !== 'trial') {
    return (
      <div className="k-page">
        <Empty icon="scope" ink="#ffe27a" title={y?.status === 'growing' ? `${y.name} is at the academy now` : 'That trialist has gone home'} line="Nothing to tie here.">
          <Action wide onClick={() => go('/football/academy')}>The academy</Action>
        </Empty>
      </div>
    );
  }
  const full = w.academyUsed >= w.rules.academy;
  const done = (ok: boolean) => ok && go('/football/academy', undefined, { replace: true });
  const tie = (l: YouthLink) => { void tieTrialist(y.id, l).then(done); };
  const ownName = y.what.replace(/^./, (ch) => ch.toUpperCase());
  const ownListed = (opts ?? []).some((o) => o.name.toLowerCase() === ownName.toLowerCase());
  return (
    <div className="k-page">
      <h2 className="kd-q">Tie {y.name} to a habit</h2>
      <Note>It only counts on days you really log it. His own habit joins your checklist; or pick one you already keep.</Note>
      {full && <Panel ink="#ffe27a"><PanelTop name="The academy is full" c="#ffe27a" /><span>{w.rules.academy} of {w.rules.academy} places taken. A place frees up when a youngster is promoted or leaves.</span></Panel>}
      <div className="kb-rows">
        {!y.exercise && !ownListed && (
          <button type="button" className="k-panel k-tap kd-target" style={{ ['--ink' as string]: '#ffe27a' }} disabled={full} onClick={() => { void tieToOwnHabit(y.id).then(done); }}>
            <b style={{ color: '#ffe27a' }}>His own: {ownName}</b><span className="k-q">Joins your checklist · one tick a day on Today</span>
          </button>
        )}
        {(opts ?? []).map((o) => {
          const c = o.link.kind === 'exercise' ? '#ff9a76' : '#f4aedb';
          return (
            <button key={`${o.link.kind}:${o.link.id}`} type="button" className="k-panel k-tap kd-target" style={{ ['--ink' as string]: c }} disabled={full} onClick={() => tie(o.link)}>
              <b style={{ color: c }}>{o.name}</b><span className="k-q">{o.link.kind === 'exercise' ? 'An exercise in the coach’s plan' : 'A checklist habit · ticks on Today'}{o.kept ? ' · one you already keep' : ' · new'}</span>
            </button>
          );
        })}
      </div>
      {opts && opts.length > 0 && <Note>Want something else? Add it to the checklist in Settings, or to the coach's plan, and come back.</Note>}
      <Action quiet onClick={() => { void letTrialistGo(y.id, w.today).then(() => go('/football/trials', undefined, { replace: true })); }}>Let {y.name} go · no penalty</Action>
    </div>
  );
}

/** The academy (round seven): sessions from the habit, growth from kept bedtimes, under the moon. */
/** A ring that fills to `frac`, the number written in its middle (board 23, c23-academy). */
function Ring({ frac, c, mid }: { frac: number; c: string; mid: string }) {
  const L = 2 * Math.PI * 26;
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="7" />
      {frac > 0 && <circle className="f" cx="32" cy="32" r="26" fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" transform="rotate(-90 32 32)" style={{ '--l': `${(L * Math.min(1, frac)).toFixed(1)}` } as CSSProperties} />}
      <text x="32" y="38" textAnchor="middle" className="rg-n">{mid}</text>
    </svg>
  );
}
/** A youngster at the academy: their card, then sessions and growth as rings, the numbers also as words. */
export function AcademyCard({ y, need, tonight, lead, nightly }: { y: FbSquadRow; need: number; tonight: number; lead?: boolean; nightly?: boolean }) {
  const n = y.sessions?.length ?? 0, g = y.growth ?? 0;
  return (
    <YouthCard y={y}>
      <span className="ln">{y.axis}{y.link ? '' : nightly ? ' · tie to a habit to count sessions' : ' · not tied to a habit: nothing counts'}{tonight ? ` · +${tonight} last night` : ''}</span>
      <div className="rg">
        <div><Ring frac={n / need} c={UNIT_COLOUR[y.axis as Unit]} mid={`${n}/${need}`} /><span>{n} of {need} sessions</span></div>
        <div><Ring frac={g / PROMOTE_GROWTH} c="#ffe27a" mid={String(g)} /><span>{g} of {PROMOTE_GROWTH} growth</span></div>
      </div>
      <LoanOutControls player={y} />
      {!y.link && <Action quiet={!lead} onClick={() => go('/football/club', { view: 'deals' })}>Tie to a habit</Action>}
    </YouthCard>
  );
}
/** The academy's empty places, each named as free. */
export function FreePlaces({ n }: { n: number }) {
  return <>{Array.from({ length: Math.max(0, n) }, (_, i) => <div key={i} className="t23-free">{i === 0 ? 'A free place. Tie a trialist to a habit and they start here.' : 'A free place.'}</div>)}</>;
}

export function AcademyPage() {
  const w = useWorld();
  if (!w) return null;
  const need = w.rules.promoteSessions;
  const nightly = !!w.save.switch2a && w.today >= w.save.switch2a.on;
  return (
    <div className="k-page">
      <div className="kb-lead kw-night">
        <Moon stars={10} />
        <Hero value={w.academyUsed} ink="#ffe27a" label={`of ${w.rules.academy} places`} />
      </div>
      {w.academy.length === 0 && (
        <Empty icon="book" ink="#ffe27a" title={w.academyUsed ? 'Nobody waiting for a place' : 'Nobody at the academy yet'} line="Trialists come on trial days; tie one to a habit and they start here.">
          <Action wide onClick={() => go('/football/trials')}>Trials</Action>
        </Empty>
      )}
      <div className="t23-list">
        {w.academy.map((y) => (
          <AcademyCard key={y.id} y={y} need={need} tonight={y.lastGrow && y.lastGrow.on === w.save.lastPlayed ? y.lastGrow.n : 0} lead={y.id === w.academy.find((x) => !x.link)?.id} nightly={nightly} />
        ))}
        {w.academy.length > 0 && <FreePlaces n={w.rules.academy - w.academyUsed} />}
      </div>
      <Note>{nightly ? `${ACADEMY_NIGHTLY} ${ACADEMY_PROMOTION}` : 'They grow overnight on nights you keep your bedtime. Rest days double it. Growth pauses, never goes back. A loan in the same unit makes them grow half as fast again. Only youngsters tied to a habit take a place.'}</Note>
      {w.academy.length > 0 && <Action quiet onClick={() => go('/football/trials')}>Trials</Action>}
    </div>
  );
}

const NATION_HUES = ['#ffd56a', '#8fdcb6', '#ff7d9c', '#93c3dc', '#c4abff', '#ff9a76'];
/** International duty (round seven): who's away, for which nation, and the days logged. */
export function DutyPage() {
  const w = useWorld();
  if (!w) return null;
  const view = w.intl;
  const past = w.g.duty.filter((d) => d.settled).slice(-12).reverse();
  const byId = new Map(w.players.map((p) => [p.id, p]));
  const nations = Object.entries(w.g.nations).filter(([id]) => byId.get(id)?.status === 'squad');
  return (
    <div className="k-page">
      {view ? <BreakPanel b={view} full /> : (
        <>
          <div className="kb-lead">
            <Hero value={nations.length} ink="#ff7d9c" label={nations.length === 1 ? 'nation in the squad' : 'nations in the squad'} />
            {!w.noBreaks && <span className="k-r k-q">no break on now</span>}
          </div>
          {w.noBreaks ? (
            <Note>International duty appears in club news on season days {DUTY_STORY_DAYS.join(' and ')}. A strong week for a called-up player’s habit can earn a trait or +1 to an attribute.</Note>
          ) : (
            <Note>Two breaks a season, before days 14 and 30: three days with no league games. Players called up play for their nation; log their habit on {DUTY_NEEDS} of the {BREAK_DAYS} days and they come back with a trait or +{DUTY_ATTR} to an attribute.</Note>
          )}
        </>
      )}
      <Sect>Nations</Sect>
      <Panel ink="#ff7d9c">
        {nations.map(([id, code], i) => { const p = byId.get(id)!; return <div key={id} className="k-row" style={{ minHeight: 36 }}><b style={{ color: NATION_HUES[i % NATION_HUES.length] }}>{nationName(code)}</b><span>{p.name}</span></div>; })}
      </Panel>
      <Note>A name that carries a nation plays for it. Everyone else was given one at random, for good.</Note>
      {past.length > 0 && (
        <>
          <Sect>Back from duty</Sect>
          <div className="kb-rows">
            {past.map((d) => {
              const got = byId.get(d.player)?.duty?.find((x) => x.nation === d.nation && d.days.includes(x.on));
              return <Panel key={`${d.season}:${d.n}:${d.player}`} ink="#ff7d9c"><PanelTop name={`${d.name} · ${nationName(d.nation)}`} c="#ff7d9c" /><span className="k-q">Season {d.season}, break {d.n} · {d.days.length} of {BREAK_DAYS} days{d.settled === 'trait' ? ` · trait: ${got?.trait ?? 'new'}` : d.settled === 'attr' ? ` · +${got?.d ?? DUTY_ATTR} ${got?.attr ?? ''}` : ' · quiet trip'}</span></Panel>;
            })}
          </div>
        </>
      )}
    </div>
  );
}
/** The break on Tonight and on the duty page: "International break · 3 days", "On duty", the list. */
export function BreakPanel({ b, full }: { b: BreakView; full?: boolean }) {
  if (full) {
    return (
      <>
        <div className="kb-lead">
          <Hero value={b.rows.length} ink="#ff7d9c" label="on duty" />
          <span className="k-r k-q">day {b.day} of {BREAK_DAYS}</span>
        </div>
        <Note>No league games for {BREAK_DAYS} days. Log a player's habit on {DUTY_NEEDS} of the {BREAK_DAYS} days and they come back with a trait or +{DUTY_ATTR} to an attribute.</Note>
        <div className="kb-rows">
          {b.rows.map((r, i) => {
            const c = NATION_HUES[i % NATION_HUES.length];
            return (
              <Panel key={r.player} ink={c}>
                <PanelTop name={nationName(r.nation)} c={c} right={`${r.days.length} of ${BREAK_DAYS} days`} />
                <Bar pct={(r.days.length / DUTY_NEEDS) * 100} c={c} label={`${r.days.length} of ${DUTY_NEEDS} days needed`} />
                <span className="k-q">{r.name}{fromName(r.name, r.nation) ? '' : ' · drawn for good'}{r.today ? ' · logged today' : ''}</span>
              </Panel>
            );
          })}
        </div>
      </>
    );
  }
  const Title = 'b';
  return (
    <section className="fbt-card fbg-break" style={col('#ff7d9c')}>
      <span className="fbt-lb">International break · day {b.day} of {BREAK_DAYS}</span>
      <Title className="fbt-t2">On duty</Title>
      <span>No league games for {BREAK_DAYS} days. Log a player's habit on {DUTY_NEEDS} of the {BREAK_DAYS} days and they come back with a trait or +{DUTY_ATTR} to an attribute.</span>
      <div className="fbg-duty">
        {b.rows.map((r, i) => (
          <p key={r.player} style={col(NATION_HUES[i % NATION_HUES.length])}>
            <span><b>{nationName(r.nation)}</b><small>{r.name}{fromName(r.name, r.nation) ? '' : ' · drawn for good'}</small></span>
            <em><span><b className="fbt-n">{r.days.length}</b> of {BREAK_DAYS} days</span>{r.today && <small>✓ logged today</small>}</em>
          </p>
        ))}
      </div>
      <button type="button" className="fbt-btn sm" onClick={() => go('/football/duty')}>Who's away</button>
    </section>
  );
}

/**
 * The morning on Tonight (round seven): overnight at the academy, trialists, the scout line, loans arriving. Tonight
 * places the parts itself (`only`): the academy's overnight growth under the trials picture, the rest (loans, the
 * break) under the hero; its scout and trials are drawn there. Left out, everything shows, as before.
 */
export function MorningCards({ m, only }: { m: Morning; only?: 'academy' | 'rest' }) {
  const show = (part: 'academy' | 'rest') => !only || only === part;
  return (
    <>
      {show('rest') && m.arrivals.map((s) => {
        if (s.world) return (
          <button key={s.key} type="button" className="fbt-banner fbg-arrive" style={col(UNIT_COLOUR[s.unit])} onClick={() => go('/football/loan', { key: s.key })}>
            <span className="fbt-lb">On loan</span><b className="fbt-t2">{s.world.name} has arrived</b><small>{s.unit}</small>
          </button>
        );
        const d = loanById(s.loan);
        return d ? (
          <button key={s.key} type="button" className="fbt-banner fbg-arrive" style={col(TIER_COLOUR[d.tier])} onClick={() => go('/football/loan', { key: s.key })}>
            <span className="fbt-lb">On loan · {LOAN_DAYS} days</span><b className="fbt-t2">{d.name} has arrived</b><small>{LOAN_TIER_NAME[d.tier]} · {d.unit} · tap to meet them</small>
          </button>
        ) : null;
      })}
      {show('rest') && m.farewells.map((s) => {
        const d = loanById(s.loan);
        return d ? (
          <button key={s.key} type="button" className="fbt-banner fbg-arrive" style={col(TIER_COLOUR[d.tier])} onClick={() => go('/football/loan-bye', { key: s.key })}>
            <span className="fbt-lb">Seven days, done</span><b className="fbt-t2">{d.name} has gone home</b><small>{d.unit} · tap to wave goodbye</small>
          </button>
        ) : null;
      })}
      {!only && m.newTrials && m.trials.length > 0 && (
        <button type="button" className="fbt-banner fbg-arrive" style={col('#ffe27a')} onClick={() => go('/football/trials')}>
          <span className="fbt-lb">Academy trials</span><b className="fbt-t2">{m.trials.length === 1 ? 'One came' : `${m.trials.length} came`} to the trials</b><small>Drawn by this week's sleep · tie them to a habit</small>
        </button>
      )}
      {show('academy') && m.grew.length > 0 && (
        <section className="fbg-over" style={col('#ffe27a')}>
          <i className="fbg-mo" aria-hidden="true" />
          <span><b>Overnight at the academy</b><small>{m.grew.map((g) => `${g.name} grew +${g.n}`).join(' · ')} · bedtime kept</small></span>
        </section>
      )}
      {show('rest') && m.intl && <BreakPanel b={m.intl} />}
      {!only && m.scout && (
        <section className="fbg-scout" style={col(UNIT_COLOUR[m.scout.unit])}>
          <span className="fbt-lb">The scout</span>
          <b>{m.scout.line}</b>
          {m.scout.weak && <small>{m.scout.weak.line}</small>}
        </section>
      )}
    </>
  );
}

/** A loan in a pack's reveal. */
export function PackLoan({ id }: { id: string }) {
  const d = loanById(id);
  if (!d) return null;
  return (
    <div className={`fbt-item loan ${d.tier}`} style={col(TIER_COLOUR[d.tier])}>
      <span className="fbt-lb">{LOAN_TIER_NAME[d.tier]} · {LOAN_DAYS} days</span>
      <span className="fbg-pk"><Viewable view={() => loanView(d)}><LoanCard loan={d} size={64} /></Viewable><span><b className="fbt-t2">{d.name}</b><span>Joins {d.unit} as soon as a slot is free.</span></span></span>
      <small>{d.trait.name}: {d.trait.text}</small>
    </div>
  );
}
