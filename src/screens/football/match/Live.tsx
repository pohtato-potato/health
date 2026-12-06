// Matchday depth (spec 2026-11-12 §3): watching the waiting league match. Before kick-off (lg-pre), live on the
// radar-as-stadium (r3-live), a call (r3-call), a goal (lg-goal), half-time (lg-half), then full time. Every number
// here comes from the same rebuilt input the store finishes with, so what you watch is what is stored.
import { bugShort, CameraScene, eventCamera, MoveScene, type BugSide } from './Broadcast';
import { CornerBug } from './Corner';
import { GoalDark } from './GoalDark';
import { BRABO_INK } from '../../../ui/inks';
import { lossInkOf } from '../Chance';
import { WaitingOdds } from './Waiting';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { db } from '../../../db/db';
import { clubCrestHtml, crestSvg } from '../../../football/art/crest';
import { clubById, STYLES, TIER_NAMES } from '../../../football/data/load';
import { nextChance, startMatch, type CallOffer, type MatchState } from '../../../football/engine';
import { weakSide, type Width } from '../../../football/matchday';

const WEAK_CHIP: Record<Width, string> = { left: 'Weak down their left', middle: 'Weak through the middle', right: 'Weak down their right' };
import { creditsFor } from '../../../football/players/credit';
import { TACTIC_NAME, TACTICS, type Tactic } from '../../../football/rotation/night';
import { useBuiltIds, useSave } from '../../../football/store/hooks';
import { pausedInput, planFor, readFor } from '../../../football/store/paused';
import { finishPaused, recordLive, startWatching } from '../../../football/store/play';
import { cupLabel, headOf, isKickedOff, waitingOf } from '../../../football/store/waiting';
import type { FbSave, PausedMatch, StoredMatch } from '../../../football/store/tables';
import type { CallPick, ChanceEvent } from '../../../football/types';
import { AXIS_INK } from '../../../ui/inks';
import { go, useRoute } from '../../../router';
import { Painting } from '../../../ui/Painting';
import { Aurora, FootballHome } from '../FootballHome';
import { FullTime } from '../FullTime';
import { Art } from '../Tonight';
import { PlayerCard } from '../players/Card';
import { Board, buzz, clubName, ElevenDots, MomentumStrip, PlanPanel, ShotMap, type BoardSide } from './MatchBits';
import { OWN } from '../../../football/store/season';
import '../../../styles/match-screen.css';
import { Action, Chip, HelpButton, Panel } from '../../../ui/kit/Kit';
import { CALL_HOW, MATCH_HOW } from '../howDaily';
import { Gremlin, Pundit } from '../Studio';
import '../../../styles/look-tonight.css';
import '../../../styles/match-art.css';
import { CallPitch, onPitch, Pitch, ShapeKey } from './Pitch';
import { WonderSave } from './Save';
import { MomentBackdrop, useMomentArt } from './MomentArt';
import { ErrorBoundary } from '../../../ui/ErrorBoundary';
import { ChanceStage, PAINTED_MS, SHOT_MS, stageFor } from './Swoop';
import { paintingUrl } from '../../../ui/Painting';
import { isGoal, liveArt } from '../../../football/art/matchArt';

import { polygon, radii } from '../../../football/radar';
import type { Credit } from '../../../football/players/types';
import { firstLandingOk } from './Replay';
import { roll, rollSeed } from './roll';
import { crowdGlow, crowdLevel, goalRamp, momentumOf } from '../../../football/crowd';
import { startMatchSound, type MatchSound } from '../../../football/matchSound';
import { WdTicker } from '../world/WdTicker';
import { setFbSetting } from '../../../football/store/save';

const run = (st: MatchState) => { while (nextChance(st)) { /* to the next stop */ } return st; };

/** /football/match?live=1&id=…: the waiting match named by the link (else the oldest), from before kick-off to full time. */
export function LiveRoute() {
  const save = useSave();
  const built = useBuiltIds();
  const [done, setDone] = useState<StoredMatch | null>(null);
  const pinned = useRoute().params.get('id');
  if (save === undefined || built === undefined) return null; // the painting choice waits for the built list, so the plan never flashes before the walk-out
  if (done) return <FootballHome section="tonight"><FullTime m={done} save={save!} /></FootballHome>;
  const p = pinned ? waitingOf(save).find((x) => x.id === pinned) : headOf(save);
  if (!save || !p) return <FootballHome section="tonight"><p className="fb-s">No match is waiting to be watched.</p><button type="button" className="fb-btn" onClick={() => go('/football')}>Back to Football</button></FootballHome>;
  const finish = async (how: 'watched' | 'skipped') => { const m = await finishPaused({ how, id: p.id }); if (m) { setDone(m); window.scrollTo(0, 0); } };
  const end = () => finish('watched');
  // Kick-off refreshes the match's input once and freezes it, so what plays here is what is stored.
  // The screen moves on when the saved match shows as kicked off, so it never plays on the old input.
  const kickOff = async () => { await startWatching(p.id); };
  if (!isKickedOff(p)) return <PreKickOff p={p} save={save} built={built} onKickOff={() => void kickOff()} onSkip={() => void finish('skipped')} />;
  return <LivePlay p={p} save={save} onEnd={end} />;
}

/** One match screen: it fills the screen above the tab bar and never scrolls, its one action at the foot. */
function Fit({ className, children, label, back }: { className?: string; children: ReactNode; label?: string; back?: ReactNode }) {
  return (
    <Aurora className={`mt-page lt-fitpage ${className ?? ''}`}>
      {back}
      <main className="fb-page lt-fit" aria-label={label}>{children}</main>
    </Aurora>
  );
}

const WALK_MS = 2500;
/** Matches whose walk-out has played (or started) this session: it runs once per match, not on every remount. */
const walkSeen = new Set<string>();

/** Before kick-off (lg-pre). */
export function PreKickOff({ p, save, onKickOff, onSkip, built, skipWalkout }: { p: PausedMatch; save: FbSave; onKickOff: () => void; onSkip: () => void; built?: readonly string[]; skipWalkout?: boolean }) {
  // Call 8: the walk-out painting plays ~2.5 s (a tap skips it), then the line-up sits behind the plan and the eleven.
  const where = { save, home: p.prep.braboHome, oppId: p.prep.oppId, matchId: p.id, built };
  const walkArt = useMomentArt('walkout', where);
  const lineArt = useMomentArt('lineup', where);
  const [walked, setWalked] = useState(Boolean(skipWalkout) || walkSeen.has(p.id));
  const walking = Boolean(walkArt) && !walked;
  if (walking) walkSeen.add(p.id);
  // A walk-out painting that will not load is today's screen: skip straight to the plan.
  const walkId = walking ? walkArt!.id : undefined;
  useEffect(() => {
    const url = walkId ? paintingUrl(walkId) : null;
    if (!url) { if (walkId) setWalked(true); return; }
    const img = new Image();
    img.onerror = () => setWalked(true);
    img.src = url;
    return () => { img.onerror = null; };
  }, [walkId]);
  useEffect(() => {
    if (!walking) return;
    const t = setTimeout(() => setWalked(true), WALK_MS);
    return () => clearTimeout(t);
  }, [walking]);
  const opp = clubById(p.prep.oppId);
  const row = useLiveQuery(() => db.fbClubs.get(p.prep.oppId), [p.prep.oppId]);
  const rating = row?.rating ?? opp.rating ?? 50;
  const tier = row?.tier ?? opp.tier;
  const gap = p.prep.braboTier - tier;
  const read = readFor(p, save);
  const plan = planFor(save, p.date, p.prep.tactic.pick);
  const tactic = save.tactics?.[p.date] ? { pick: save.tactics[p.date], by: 'you' as const } : p.prep.tactic;
  const style = STYLES[p.style];
  // A cup, continental, play-off or friendly match: no plan board, the assistant picks (the night's own tactic, no calls).
  const cup = cupLabel(p);
  if (walking) {
    return (
      <Aurora className="mt-page lt-fitpage lt-walkpage">
        <div className="lt-walk" role="button" tabIndex={0} aria-label="Walk-out. Tap to skip." onClick={() => setWalked(true)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setWalked(true); }}>
          <MomentBackdrop art={walkArt} />
          <span className="lt-walk-bloom" aria-hidden="true" />
        </div>
      </Aurora>
    );
  }
  return (
    <Fit className={`mx-page lt-pre${lineArt ? ' lt-pre-art' : ''}`} label="Before kick-off" back={<MomentBackdrop art={lineArt} />}>
      <div className="lt-mtop">
        <span className="lt-cap">{cup ? `Last night · ${cup} · ${p.prep.braboHome ? 'home' : 'away'}` : `Last night · ${TIER_NAMES[String(p.prep.braboTier)] ?? `Division ${p.prep.braboTier}`}${p.prep.matchday ? ` · matchday ${p.prep.matchday}` : ''} · ${p.prep.braboHome ? 'home' : 'away'}`}</span>
        <HelpButton how={MATCH_HOW} />
      </div>
      <div className="md-opp">
        <Art svg={clubCrestHtml(opp, 48)} className="crest-ground" />
        <span><b className="md-oname">{opp.name}</b><span className="k-q">Rated {Math.round(rating)}{gap ? ` · ${Math.abs(gap)} division${Math.abs(gap) === 1 ? '' : 's'} ${gap > 0 ? 'above' : 'below'} you` : ' · your division'}</span></span>
      </div>
      <div className="k-chips">
        {opp.known.slice(0, 2).map((a) => <Chip key={a.name} ink="#ff9a76">{a.name}</Chip>)}
        {style?.say && <Chip ink="#93c3dc">{style.say}</Chip>}
        {read.weakKnown && <Chip ink="#8fdcb6">{WEAK_CHIP[weakSide(p.prep.oppId)]}</Chip>}
      </div>
      <WaitingOdds id={p.id} />
      {!cup && <PlanPanel date={p.date} tactic={tactic} plan={plan} read={read} xi={[]} cards={save.tacticCards ?? []} compact />}
      <div className="lt-eleven"><span className="lt-cap">Your eleven</span><ElevenDots xi={p.prep.xi} /></div>
      <div className="lt-foot">
        <Action wide onClick={onKickOff}>Kick off</Action>
        <button type="button" className="lt-skip" onClick={onSkip}>Skip to the result</button>
      </div>
    </Fit>
  );
}

// A chance: the move comes in, the ball rolls (O44; a retake rolls again after "Chance 2 of 2"), then the result.
// A shot lasts as long as its roll; a goal-line roll's result holds for the verdict and the close-up easing back,
// and a goal shows its verdict and burst on the pitch before the goal screen.
type Phase = 'enter' | 'shot' | 'retry' | 'shot2' | 'result';
const MS = { enter: 1800, retry: 1800, result: 1400, lineResult: 2600, goal: 1000, lineGoal: 1800 };

/** The score bug in the corner (spec 6.1): crests on a dark plate, the score, the minute. Home club first. */
function LiveBug({ p, save, score, minute }: { p: PausedMatch; save: FbSave; score: [number, number]; minute: number }) {
  const opp = clubById(p.prep.oppId);
  const own: BugSide = { name: 'Brabo', short: 'BRA', crest: crestSvg(save.crest.step, save.crest.opt, 30), n: score[0], ours: true };
  const them: BugSide = { name: clubName(opp.id), short: bugShort(clubName(opp.id)), crest: clubCrestHtml(opp, 30), n: score[1], ours: false };
  return <CornerBug sides={p.prep.braboHome ? [own, them] : [them, own]} minute={minute} />;
}

function Scoreboard({ p, save, score, minute, label, from }: { p: PausedMatch; save: FbSave; score: [number, number]; minute?: number; label?: ReactNode; from?: [number, number] }) {
  const own: BoardSide = { id: OWN, crest: crestSvg(save.crest.step, save.crest.opt, 40), n: score[0], from: from?.[0] };
  const them: BoardSide = { id: p.prep.oppId, crest: clubCrestHtml(clubById(p.prep.oppId), 40), n: score[1], from: from?.[1] };
  const sides: [BoardSide, BoardSide] = p.prep.braboHome ? [own, them] : [them, own];
  const clock = label ?? (minute !== undefined ? <><b>{minute}′</b> of 90</> : undefined);
  return <Board sides={sides} clock={clock} label={`${clubName(sides[0].id)} ${sides[0].n}, ${clubName(sides[1].id)} ${sides[1].n}${minute !== undefined ? `, ${minute} minutes` : ''}`} />;
}

/** Live (r3-live), with the calls, the goals and half-time as they come. */
export function LivePlay({ p, save, onEnd }: { p: PausedMatch; save: FbSave; onEnd: () => void }) {
  const st = useMemo(() => run(startMatch(pausedInput(p, save, { watch: true }))), [p, save]);
  // Leaving mid-match and coming back picks up at the last decision you made.
  const [k, setK] = useState(() => {
    const last = p.picks.length ? (st.made[p.picks.length - 1]?.slot ?? 0) : 0;
    const half = p.halfSeen ? st.chances.findIndex((c) => c.minute > 45) : -1;
    return Math.max(0, last, half);
  });
  const [phase, setPhase] = useState<Phase>('enter');
  const [goal, setGoal] = useState<number | null>(null);
  // One tap per decision: the screen waits for the stored answer before it moves on.
  const [busy, setBusy] = useState(false);
  useEffect(() => setBusy(false), [p]);
  const once = (f: () => Promise<void>) => { if (busy) return; setBusy(true); void f(); };
  const c = st.chances[k];
  // A painting that will not load is left out, and that chance plays on today's Pitch.
  const [badArt, setBadArt] = useState<string[]>([]);
  const stage = c ? stageFor(c, (kind) => { const id = liveArt(kind); return id && !badArt.includes(id) ? id : undefined; }) : undefined;
  const painted = Boolean(stage);
  const credits = useMemo(() => creditsFor({ seed: p.input.seed, chances: st.chances, score: [0, 0], xg: [0, 0], moments: [] }, p.prep.xi, clubById(p.prep.oppId).name, undefined, p.prep.setPiece, p.prep.oppXi), [st, p]);
  // The two possible rolls of this chance, the same as its replay will roll them.
  const rolls = useMemo(() => {
    if (!c || c.kept) return null;
    const first = { seed: rollSeed(p.input.seed, k, false), land: c.land, ok: firstLandingOk(c), close: c.glDist !== null };
    const second = c.retake && { seed: rollSeed(p.input.seed, k, true), land: c.retake.land, ok: c.retake.ok, close: false };
    return { first: { ...first, ms: roll(c, first.land, first.seed, first.close).ms }, second: second && { ...second, ms: roll(c, second.land, second.seed, false).ms } };
  }, [c, k, p.input.seed]);
  const shot = rolls && (phase === 'shot2' || (phase === 'result' && rolls.second) ? rolls.second! : rolls.first);
  useEffect(() => {
    if (!c || goal !== null) return;
    const next = () => { setK(k + 1); setPhase('enter'); };
    const toResult = () => setPhase('result');
    const close = !!shot?.close;
    const T = painted ? PAINTED_MS : MS;
    // The painted ways play their own 8 s staging; the roll's own length only times today's Pitch.
    const wait = c.kept ? MS.enter : phase === 'enter' ? T.enter : phase === 'shot' || phase === 'shot2' ? (painted ? SHOT_MS : shot!.ms) : phase === 'retry' ? (close ? T.lineResult : T.retry)
      : isGoal(c) ? (close ? T.lineGoal : T.goal) : close ? T.lineResult : T.result;
    const t = setTimeout(() => {
      if (c.kept) return next();
      if (phase === 'enter') setPhase('shot');
      else if (phase === 'shot') { if (rolls?.second) setPhase('retry'); else toResult(); }
      else if (phase === 'retry') setPhase('shot2');
      else if (phase === 'shot2') toResult();
      else if (isGoal(c) || c.tag === 'WONDER SAVE') setGoal(k);
      else next();
    }, wait);
    return () => clearTimeout(t);
  }, [c, k, phase, goal, rolls, shot, painted]);
  const upTo = st.chances.slice(0, c ? k + (phase === 'result' ? 1 : 0) : k);
  const score: [number, number] = [upTo.filter((x) => x.side === 'atk' && x.ok && !x.kept).length, upTo.filter((x) => x.side === 'def' && !x.ok).length];
  const minute = c ? c.minute : st.stop?.kind === 'half' ? 45 : st.stop?.kind === 'call' ? st.stop.offer.minute : 90;

  // The crowd as a meter (board 11): one momentum from the chances so far (the strip's own spells) sets the light and the noise.
  const momentum = momentumOf(upTo, minute);
  // Match sound (call 11): made only inside the tap on the button, closed when this match unmounts.
  const sound = useRef<MatchSound | undefined>(undefined);
  const [soundOn, setSoundOn] = useState(false);
  useEffect(() => () => { sound.current?.close(); sound.current = undefined; }, []);
  const toggleSound = () => {
    if (sound.current) { sound.current.close(); sound.current = undefined; setSoundOn(false); void setFbSetting('matchSound', false); return; }
    const s = startMatchSound();
    if (!s) return;
    sound.current = s; setSoundOn(true); void setFbSetting('matchSound', true);
    s.level(crowdLevel(momentum), 200);
  };
  useEffect(() => { sound.current?.level(crowdLevel(momentum), 600); }, [momentum, soundOn]);
  useEffect(() => { if (soundOn && c && phase === 'shot') sound.current?.kick(); }, [soundOn, c, phase, k]);
  useEffect(() => { if (soundOn && c && phase === 'result' && isGoal(c)) sound.current?.net(); }, [soundOn, c, phase, k]);
  useEffect(() => {
    if (!soundOn || goal === null) return;
    const gc = st.chances[goal];
    if (gc.tag === 'WONDER SAVE') return;
    const r = goalRamp(gc.side === 'atk' ? 'swell' : 'groan', momentum).rest;
    if (gc.side === 'atk') sound.current?.swell(r); else sound.current?.groan(r);
  }, [soundOn, goal, st]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (soundOn && !c && !st.stop) sound.current?.whistle(3); }, [soundOn, c, st]);
  useEffect(() => { if (soundOn && k === 0 && phase === 'enter') sound.current?.whistle(1); }, [soundOn]); // eslint-disable-line react-hooks/exhaustive-deps

  if (goal !== null && st.chances[goal].tag === 'WONDER SAVE') return <WonderSaveView c={st.chances[goal]} p={p} save={save} score={score} credit={credits.find((x) => x.i === goal && x.kind === 'save')} onOn={() => { setGoal(null); setK(goal + 1); setPhase('enter'); }} />;
  if (goal !== null) return <GoalView c={st.chances[goal]} p={p} save={save} score={score} chances={st.chances.slice(0, goal + 1)} credit={credits.find((x) => x.i === goal)} mine={credits.filter((x) => x.kind === 'goal' && x.i <= goal && x.player === credits.find((y) => y.i === goal)?.player).map((x) => st.chances[x.i].minute)} onOn={() => { setGoal(null); setK(goal + 1); setPhase('enter'); }} />;
  if (!c) {
    if (st.stop?.kind === 'call') return <CallView offer={st.stop.offer} p={p} save={save} chances={st.chances} onPick={(pick) => once(() => recordLive({ pick }, p.id))} />;
    if (st.stop?.kind === 'half') return <HalfView p={p} save={save} chances={st.chances} score={score} onGo={(half2) => once(() => recordLive({ halfSeen: true, half2 }, p.id))} />;
    // The final whistle (lg-full's first beat): the score, the ninety minutes as a strip and a map, then full time.
    const won = score[0] > score[1], lost = score[0] < score[1];
    return (
      <Fit className={`mx-page lt-whistle ${won ? 'w' : lost ? 'l' : 'd'}`} label="Full time">
        <Scoreboard p={p} save={save} score={score} label={<b>Full time</b>} />
        <p className="lt-word">{won ? 'A win.' : lost ? 'A defeat.' : 'A draw.'}</p>
        <MomentumStrip chances={st.chances} />
        <div className="lt-map"><ShotMap chances={st.chances} /></div>
        <div className="lt-foot"><Action wide onClick={onEnd}>See full time</Action></div>
      </Fit>
    );
  }
  const cam = eventCamera(c);
  const opponentLine = credits.find((credit) => credit.i === k && (credit.kind === 'opp-goal' || credit.kind === 'opp-miss'))?.line;
  const verdict = phase === 'result' ? (opponentLine ?? (isGoal(c) ? (c.side === 'atk' ? 'Goal.' : 'They score.') : c.side === 'atk' ? 'It stays out.' : 'Stopped.')) : null;
  const rolling = phase === 'shot' || phase === 'shot2';
  // A goal's own digit lands in the goal sequence that follows, so the bug holds the score before it until then.
  const shown: [number, number] = verdict && isGoal(c) ? [score[0] - (c.side === 'atk' ? 1 : 0), score[1] - (c.side === 'def' ? 1 : 0)] : score;
  // Today's pictures (no painting): the move with no names on it, then the pitch. The play view shows no move list.
  const plain = phase === 'enter' && !c.kept ? (
            cam
              ? <CameraScene key={`m${k}`} kind={cam} chain={[]} inks={{ us: BRABO_INK, them: lossInkOf(p.prep.oppId) }} />
              : <MoveScene key={`m${k}`} c={c} chain={[]} inks={{ us: BRABO_INK, them: lossInkOf(p.prep.oppId) }} />
          ) : (
            <>
            <i className="lt-flood" aria-hidden="true" />
            <Pitch
              s={{ chance: c, ball: phase === 'enter' || !shot ? undefined : shot.land, flying: rolling, zoom: !!shot?.close, save: phase === 'result' && c.side === 'def' && c.ok, resultKey: k, roll: shot ? { seed: shot.seed, ok: shot.ok } : undefined }}
              dots={st.chances.slice(0, k)}
            />
            </>
          );
  // The play view is the score bug, the chance and the crowd (spec 6.1). The verdict is for screen readers only; Skip and Sound stay small at the foot.
  return (
    <Fit className={`mx-page mx-live lt-live ms-live ${c.side}`} label="The match, live">
      <div className="mx-stage lt-stadium" style={{ ['--m' as string]: crowdGlow(momentum) } as CSSProperties}>
        <i className="lt-crowd mx-crowd" aria-hidden="true" />
        <ErrorBoundary resetKey={`${k}-${phase}`} fallback={() => plain}>
          <ChanceStage c={c} stage={stage} phase={phase} k={k} shot={shot ? { land: shot.land, ok: shot.ok } : undefined}
          onFail={(id) => setBadArt((b) => (b.includes(id) ? b : [...b, id]))}
          fallback={plain} />
        </ErrorBoundary>
      </div>
      <div className="mx-corner"><LiveBug p={p} save={save} score={shown} minute={minute} /></div>
      {p.prep.comp === 'league' && <div className="mx-ticker" style={{ position: 'absolute', left: 8, right: 8, bottom: 48, fontSize: 12, pointerEvents: 'none' }}><WdTicker minute={minute} compact /></div>}
      <span className="mx-sr" role="status">{verdict}</span>
      <div className="mx-foot"><button type="button" className="ms-sound" aria-pressed={soundOn} onClick={toggleSound}>{soundOn ? 'Sound on' : save.matchSound ? 'Tap for sound' : 'Sound off'}</button><button type="button" className="ms-skip" onClick={onEnd}>Skip to the result</button></div>
    </Fit>
  );
}

const SITUATION: Record<string, string> = {
  'Counter-attack': 'A break is on. {opp} are stretched.',
  'Set piece': 'A free kick in a good spot.',
  'Through ball': 'A gap opens between their lines.',
  'Tap-in': 'The ball drops loose in their box.',
};
const CALL_LABEL: Record<CallPick, string> = { high: 'Win it high', work: 'Work it', break: 'Break', take: 'Take it on', shoot: 'Shoot', keep: 'Keep the ball' };
const fair = (pct: number) => (pct >= 55 ? 'A good chance.' : pct >= 30 ? 'A fair chance.' : 'A long way out.');

function Failed({ on }: { on: () => void }) {
  useEffect(on, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** The moment freezes (board 11): the painting drains of colour and the player on the ball is ringed in our orange. It sits in the call's frame. */
function FrozenBack({ id, onFail }: { id: string; onFail: () => void }) {
  return (
    <div className="cf-back" data-art={id} aria-hidden="true">
      <div className="cf-plate" style={{ ['--fy' as string]: 0.6 } as CSSProperties}>
        <Painting id={id} className="cf-img cf-drain" eager fallback={<Failed on={onFail} />} />
        <svg className="cf-ring" viewBox="0 0 90 160"><circle cx="40" cy="98" r="13" className="r1" /><circle cx="40" cy="98" r="17.5" className="r2" /></svg>
      </div>
    </div>
  );
}

/**
 * A call (spec 6.2, board 3): the frozen picture framed, the question set into it, and three slabs below in their axis
 * inks, each leading with its chance in big figures ("7%", "1%", "Safe"), then one line saying what it does.
 */
export function CallView({ offer, p, save, onPick }: { offer: CallOffer; p: PausedMatch; save: FbSave; chances: ChanceEvent[]; onPick: (pick: CallPick) => void }) {
  const opp = clubById(p.prep.oppId);
  // The frozen painting (board 11). One that will not load is left out, and the frame holds the shapes on the pitch instead.
  const [bad, setBad] = useState(false);
  const frozen = bad ? undefined : liveArt('freeze');
  const slabs = offer.options.map(({ pick, axis, pct }) => {
    const ink = AXIS_INK[axis ?? (pick === 'keep' ? 'Routine' : 'Power')];
    const dashed = pick === 'shoot';
    const line = {
      high: `Win it back and shoot. ${fair(pct)}`,
      work: 'Play a through ball on your next attack.',
      break: `Hit them on the counter. ${fair(pct)}`,
      take: `${axis} takes it on. ${fair(pct)}`,
      shoot: 'From range. A screamer if it lands.',
      keep: pct ? `No shot. Their next attack is ${pct} points easier to stop.` : 'No shot. They have no attack left to stop.',
    }[pick];
    return { pick, ink, pct, dashed, line, fig: pick === 'keep' ? 'Safe' : `${pct}%` };
  });
  const situation = offer.options.find((o) => o.axis)?.type;
  const own: BugSide = { name: 'Brabo', short: 'BRA', crest: crestSvg(save.crest.step, save.crest.opt, 30), n: offer.score[0], ours: true };
  const them: BugSide = { name: clubName(opp.id), short: bugShort(clubName(opp.id)), crest: clubCrestHtml(opp, 30), n: offer.score[1], ours: false };
  return (
    <Fit className="mx-page mx-call" label={`Call ${offer.n} of ${offer.of}`}>
      <div className="mx-calltop">
        <CornerBug sides={p.prep.braboHome ? [own, them] : [them, own]} minute={offer.minute} />
        <span className="mx-calltag">Your call{offer.of > 1 ? ` · ${offer.n} of ${offer.of}` : ''}</span>
      </div>
      <figure className={`mx-frame${frozen ? ' lt-frozen' : ''}`}>
        {frozen ? <FrozenBack id={frozen} onFail={() => setBad(true)} /> : (
          <div className="mx-callstage"><CallPitch shapes={slabs.filter((o) => o.pick !== 'keep')} /></div>
        )}
        <figcaption className="mx-ask">
          <h2 className="mx-q">{(SITUATION[situation ?? ''] ?? 'A chance is on.').replace('{opp}', clubName(opp.id))} What do you shout?</h2>
          <HelpButton how={CALL_HOW} />
        </figcaption>
      </figure>
      <div className="mx-slabs">
        {slabs.map((o, i) => (
          <button key={o.pick} type="button" className="mx-slab" style={{ ['--ink' as string]: o.ink, ['--i' as string]: i } as CSSProperties} onClick={() => onPick(o.pick)}>
            <b className={`mx-pct fig${o.fig === 'Safe' ? ' mx-word' : ''}`}>{!frozen && <ShapeKey ink={o.ink} dashed={o.dashed} none={o.pick === 'keep'} />}{o.fig}</b>
            <span><b>{CALL_LABEL[o.pick]}</b><small>{o.line}</small></span>
          </button>
        ))}
      </div>
      {!frozen && <p className="mx-note">The shapes are your chances.</p>}
      <p className="mx-note">Odds from tonight’s numbers. Not watching? Your assistant takes the best odds.</p>
    </Fit>
  );
}

/** A goal (lg-goal): the page takes the scoring club's colours; Brabo's goals show the scorer's card. */
/** A wonder save (t17-save): the saver's card in your cracked shape, the odds and the score that held. */
export function WonderSaveView({ c, p, save, score, credit, built, onOn }: { c: ChanceEvent; p: PausedMatch; save: FbSave; score: [number, number]; credit?: Credit; built?: readonly string[]; onOn: () => void }) {
  const art = useMomentArt('save', { save, home: p.prep.braboHome, oppId: p.prep.oppId, matchId: p.id, built });
  const player = useLiveQuery(async () => (credit ? (await db.fbPlayers.get(credit.player)) ?? null : null), [credit?.player]);
  const opp = clubName(p.prep.oppId);
  const [home, away] = p.prep.braboHome ? ['Brabo', opp] : [opp, 'Brabo'];
  const n: [number, number] = p.prep.braboHome ? score : [score[1], score[0]];
  const state = score[0] > score[1] ? 'Lead kept' : score[0] === score[1] ? 'Still level' : 'Kept it close';
  return (
    <WonderSave minute={c.minute} fixture={`${home} v ${away}`} shape={polygon(radii(c.values, 'def'))} land={onPitch(c.retake?.land ?? c.land)} pct={c.pct} saver={credit?.name}
        score={{ home, away, n }} line={credit?.line} facts={[c.type, credit ? `${credit.unit} unit` : undefined, state].filter((x): x is string => Boolean(x))} back={<MomentBackdrop art={art} />} onOn={onOn}>
        {player && <PlayerCard card={player.card} art={player.art} seed={player.id} player={player} />}
    </WonderSave>
  );
}

export function GoalView({ c, p, save, score, credit, mine, built, onOn }: { c: ChanceEvent; p: PausedMatch; save: FbSave; score: [number, number]; chances?: ChanceEvent[]; credit?: Credit; mine: number[]; built?: readonly string[]; onOn: () => void }) {
  const ours = c.side === 'atk';
  const opp = clubById(p.prep.oppId);
  const name = clubName(opp.id);
  const from: [number, number] = ours ? [score[0] - 1, score[1]] : [score[0], score[1] - 1];
  // A goal at 88' or later that takes us from level or behind to ahead is the late winner (call 5), judged on this goal's own score.
  const late = ours && c.minute >= 88 && from[0] <= from[1] && score[0] > score[1];
  const art = useMomentArt(!ours ? 'concede' : late ? 'late-winner' : c.tag === 'SCREAMER' ? 'screamer' : 'goal', { save, home: p.prep.braboHome, oppId: p.prep.oppId, matchId: p.id, built });
  const own: BugSide = { name: 'Brabo', short: 'BRA', crest: crestSvg(save.crest.step, save.crest.opt, 30), n: score[0], ours: true };
  const them: BugSide = { name, short: bugShort(name), crest: clubCrestHtml(opp, 30), n: score[1], ours: false };
  const home = p.prep.braboHome;
  const nth = mine.length || 1;
  const tag = !ours ? undefined : late ? 'LATE WINNER' : nth === 3 ? 'HAT-TRICK' : c.tag === 'SCREAMER' ? 'SCREAMER' : undefined;
  return (
    <GoalDark art={art} theirs={!ours} minute={c.minute} tag={tag}
      line={credit?.line ?? (ours ? 'Brabo score.' : `${name} score. ${c.type}.`)}
      crest={ours ? crestSvg(save.crest.step, save.crest.opt, 112) : clubCrestHtml(opp, 112)}
      sides={home ? [own, them] : [them, own]} drop={{ side: (ours === home ? 0 : 1), from: ours ? from[0] : from[1] }}
      onBeat={() => buzz(save.buzz, ours ? [60, 40, 120] : 80)} onOn={onOn} />
  );
}

/** Half-time (lg-half): the studio painting in view, the score on a dark plate over it, then the shot map and a chance to change the plan on a scrim. */
export function HalfView({ p, save, chances, score, onGo }: { p: PausedMatch; save: FbSave; chances: ChanceEvent[]; score: [number, number]; onGo: (half2: Tactic | null) => void }) {
  const plan = planFor(save, p.date, p.prep.tactic.pick);
  const [pick, setPick] = useState<Tactic>(p.half2 ?? plan.tactic ?? p.prep.tactic.pick);
  const cup = cupLabel(p);
  const shots = chances.filter((c) => !c.kept);
  const xg = [shots.filter((c) => c.side === 'atk').reduce((t, c) => t + c.pct / 100, 0), shots.filter((c) => c.side === 'def').reduce((t, c) => t + 1 - c.pct / 100, 0)];
  const n = [shots.filter((c) => c.side === 'atk').length, shots.filter((c) => c.side === 'def').length];
  const lines = halfLines(p, chances, score);
  // The faceless studio painting sits behind everything as a plate (like the swoop's); none, or one that will not load, is today's screen.
  const studio = liveArt('studio');
  const opp = clubById(p.prep.oppId);
  const own: BugSide = { name: 'Brabo', short: 'BRA', crest: crestSvg(save.crest.step, save.crest.opt, 40), n: score[0], ours: true };
  const them: BugSide = { name: clubName(opp.id), short: bugShort(clubName(opp.id)), crest: clubCrestHtml(opp, 40), n: score[1], ours: false };
  return (
    <Fit className={`mx-page mx-half lt-half${studio ? ' lt-half-art' : ''}`} label="Half-time" back={studio ? <StudioPlate id={studio} /> : undefined}>
      <div className="mx-halftop"><CornerBug sides={p.prep.braboHome ? [own, them] : [them, own]} minute={45} label="Half-time" big /></div>
      <div className="mx-sheet">
        <div className="lt-voice g"><Gremlin /><span><b>The Gremlin</b><span>{lines[0]}</span></span></div>
        <div className="lt-voice p"><Pundit /><span><b>The pundit</b><span>{lines[1]}</span></span></div>
        <Panel className="lt-map"><ShotMap chances={chances} label="Shot map so far" />
          <div className="k-row"><span className="k-q">Chances</span><b className="fb-num fig">{n[0]} v {n[1]}</b></div>
          <div className="k-row"><span className="k-q">Expected goals</span><b className="fb-num fig">{xg[0].toFixed(1)} v {xg[1].toFixed(1)}</b></div>
        </Panel>
        {!cup && <span className="lt-cap">Change the plan?</span>}
        {!cup && (
          <div className="md-seg3">
            {TACTICS.map((t) => <button key={t} type="button" className={pick === t ? 'on' : undefined} aria-pressed={pick === t} onClick={() => setPick(t)}>{TACTIC_NAME[t]}</button>)}
          </div>
        )}
        <div className="lt-foot"><Action wide onClick={() => onGo(cup || pick === (plan.tactic ?? p.prep.tactic.pick) ? null : pick)}>Second half</Action></div>
      </div>
    </Fit>
  );
}

/** The studio painting as a cover plate: a size container, the plate cropped about its focal row, and a scrim for the words. */
function StudioPlate({ id }: { id: string }) {
  return (
    <div className="hs-back" data-art={id} aria-hidden="true">
      <div className="hs-plate"><Painting id={id} className="hs-img" eager fallback={null} /></div>
    </div>
  );
}

/** A Gremlin line and a pundit line about this match's first half (no time of any log, only tonight's numbers). */
function halfLines(p: PausedMatch, chances: ChanceEvent[], score: [number, number]): [string, string] {
  const opp = clubById(p.prep.oppId);
  const name = clubName(opp.id);
  const theirs = chances.filter((c) => c.side === 'def' && !c.kept);
  const kinds = new Map<string, number>();
  for (const c of theirs) kinds.set(c.type, (kinds.get(c.type) ?? 0) + 1);
  const main = [...kinds].sort((a, b) => b[1] - a[1])[0]?.[0];
  const v = p.prep.values;
  const low = (Object.keys(v) as (keyof typeof v)[]).reduce((a, b) => (v[b] < v[a] ? b : a));
  const grem = score[0] > score[1] ? `Ahead at the break. Nobody touch anything. Especially not ${low}.`
    : score[0] < score[1] ? `Behind at the break, and ${low} is on ${v[low]}. I am not saying it is connected. I am thinking it.`
    : `Level. ${low} on ${v[low]} is holding this together with tape.`;
  const pundit = main ? `${name} keep coming with the ${main.toLowerCase()}. That is where the second half is decided.` : `${name} have barely had a sniff. The second half is Brabo's to lose.`;
  return [grem, pundit];
}
