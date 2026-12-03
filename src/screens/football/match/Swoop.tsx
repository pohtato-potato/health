// Watching a chance, painted (Phase 3, task 5; board 11's ways, ported from live11.js). Three ways, picked by
// `watchWay`: the swoop into the goalmouth, the pitch plate, and their chance from behind your net. Painted cut-outs
// play the move, the camera pushes in and cuts, your shape is laid on the plate and the ball lands on the chance's own
// landing. Presentation only: the stored shape, landing and result are the truth. Curves are live11.js's own (its
// in-out, out and push-in); a painting that will not load reports it so the caller drops back to today's Pitch.
import { useEffect, useState, type ReactNode } from 'react';
import { liveArt, watchWay } from '../../../football/art/matchArt';
import { hexagon, polygon, radii, type Pt } from '../../../football/radar';
import type { ChanceEvent } from '../../../football/types';
import { paintingUrl } from '../../../ui/Painting';
import { ART } from '../../../art/manifest';
import { onPitch } from './Pitch';
import '../../../styles/swoop.css';

export type Way = 'swoop' | 'pitch' | 'their';
export type StagePhase = 'enter' | 'shot' | 'retry' | 'shot2' | 'result';
export interface Stage { way: Way; plates: string[] }
export interface StageShot { land: Pt; ok: boolean }

/** Each chance takes about 8 s (board 11): the move and the cut, the ball, then the verdict. Today it is about 5. */
export const ENTER_MS = 3000, SHOT_MS = 3300;
export const PAINTED_MS = { enter: ENTER_MS, retry: 1800, result: 1700, lineResult: 2500, goal: 1700, lineGoal: 2500 };
/** Board 11's slow-mo flights (swoop 2000, pitch 2200, their 1800) and its finish grade, laid on every way. */
export const FINISH_GRADE = 'saturate(1.3) contrast(1.05)';
/** Where each way looks when the plate is cropped to cover the stadium (a fraction of the plate's height). */
export const FOCUS: Record<Way, number> = { swoop: 0.5, pitch: 0.62, their: 0.59 };

type LiveKind = Parameters<typeof liveArt>[0];

/** Which painted way shows this chance, and its plates; none (today's Pitch) when its painting is missing. */
export function stageFor(c: Pick<ChanceEvent, 'side' | 'type' | 'kept'>, has: (k: LiveKind) => string | undefined = liveArt): Stage | undefined {
  if (c.kept) return undefined;
  const way = watchWay(c.side, c.type);
  if (way === 'swoop') {
    const goal = has('swoop'), pitch = has('pitch');
    return goal ? { way, plates: pitch ? [pitch, goal] : [goal] } : undefined;
  }
  const plate = has(way === 'pitch' ? 'pitch' : 'their');
  return plate ? { way, plates: [plate] } : undefined;
}

// ---- the scene, as a pure function of time (live11.js's staging and timings) ----
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
const u = (e: number, from: number, ms: number) => Math.max(0, Math.min(1, (e - from) / ms));
const along = (pts: Pt[], t: number): Pt => {
  const n = pts.length - 1, tt = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;
  const s = Math.min(n - 1e-6, tt * n), i = Math.max(0, Math.min(n - 1, Math.floor(s))), f = s - i;
  return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)];
};

const MOVE: Pt[] = [[42, 60], [60, 78], [36, 96], [47, 109]];
const DEF: Pt[] = [[50, 74], [30, 92], [56, 104], [44, 116]];
// The shape sits inside each plate's goal frame (measured on the 90 x 160 overlay, part 6): the swoop's net opening, the pitch
// plate's near goal, and, for their chance, the opening seen from behind your net. Before this the swoop's shape spilled
// below the goal line and the pitch's sat above the goal.
const GOAL = { swoop: { cx: 45, cy: 70.5, rx: 24, ry: 10.5 }, their: { cx: 45, cy: 94, rx: 30, ry: 24 }, pitch: { cx: 45.6, cy: 134.6, rx: 14.2, ry: 5.9 } };
/** The goal frame of each plate: the posts' inside edges, the bar, and the goal line (the lowest the shape may reach). */
export const GOAL_FRAME: Record<Way, { x0: number; x1: number; top: number; line: number }> = {
  swoop: { x0: 18.5, x1: 71.5, top: 58.7, line: 81 },
  pitch: { x0: 31.3, x1: 60, top: 128.6, line: 140.5 },
  their: { x0: 4, x1: 84, top: 5, line: 141 },
};
/** The extent of a way's shape (the full hexagon) on the overlay, for checks. */
export const shapeBox = (way: Way) => { const g = GOAL[way]; return { x0: g.cx - g.rx, x1: g.cx + g.rx, top: g.cy - g.ry, line: g.cy + g.ry }; };
// Board 11's legs are 900 ms; squeezed to 560 so the move, the push and the cut fit the 3 s before the shot.
const LEG = 560;

export interface Fig { team: 'us' | 'them' | 'gk'; pose: string; x: number; y: number; s: number }
export interface Scene {
  plate: 0 | 1; cam: [number, number, number]; blur: boolean; filter: string; figs: Fig[]; line: Pt[];
  ball?: { x: number; y: number; r: number }; shape?: { grow: number; open: number; kind: 'goal' | 'keep' }; landed: boolean;
}

/** The three passes down the pitch, `e` ms in. */
function buildUp(e: number): { figs: Fig[]; ball: Pt; line: Pt[] } {
  const cl = Number.isFinite(e) ? Math.max(0, Math.min(e, 3 * LEG)) : 0, i = Math.min(2, Math.floor(cl / LEG)), t = ease((cl - i * LEG) / LEG);
  const b = along([MOVE[i], MOVE[i + 1]], t);
  const us: Fig[] = MOVE.map((p, j) => ({ team: 'us', pose: j === 3 ? 'shoot' : j % 2 ? 'pass' : 'run', x: p[0] + Math.sin((i + t) * 3 + j) * 0.8, y: p[1] - 3 + (i + t) * 2.2, s: 0.8 + j * 0.07 }));
  const them: Fig[] = DEF.map((p, j) => ({ team: 'them', pose: 'run', x: p[0] + (b[0] - p[0]) * 0.18 * t, y: p[1] - 3 + (i + t) * 1.6, s: 0.85 + j * 0.07 }));
  return { figs: [...us, ...them], ball: b, line: [...MOVE.slice(0, i + 1), b] };
}

const NEAR = (g: { cx: number; cy: number; rx: number; ry: number }, p: Pt): Pt => { const q = onPitch(p); return [g.cx + q[0] * g.rx, g.cy + q[1] * g.ry]; };

/** `e`: ms into `phase`. 'retry' holds the end of the move; 'result' holds the end of the shot. */
export function sceneAt(way: Way, phase: StagePhase, e: number, shot: StageShot | undefined, goal: boolean): Scene {
  const s = baseScene(way, phase, Number.isFinite(e) && e > 0 ? e : 0, shot, goal);
  return phase === 'result' ? { ...s, filter: FINISH_GRADE } : s;
}

function baseScene(way: Way, phase: StagePhase, e: number, shot: StageShot | undefined, goal: boolean): Scene {
  const inEnter = phase === 'enter' || phase === 'retry';
  const ee = phase === 'retry' ? ENTER_MS : inEnter ? e : SHOT_MS;
  const base: Scene = { plate: 0, cam: [1, 0, 0], blur: false, filter: '', figs: [], line: [], landed: false };
  const g = GOAL[way];
  const land = shot ? NEAR(g, shot.land) : [g.cx, g.cy] as Pt;
  const settled = phase === 'result';
  const sc = inEnter ? 0 : settled ? SHOT_MS : e;

  if (way === 'swoop') {
    if (inEnter) {
      if (ee < 2280) {
        const b = buildUp(ee), p = u(ee, 1680, 600);
        const s = lerp(1, 2.6, p * p), y = lerp(0, -40, p * p);
        return { ...base, cam: [s, 0, y], figs: b.figs, line: b.line, ball: { x: b.ball[0], y: b.ball[1], r: 0.9 } };
      }
      const p = u(ee, 2280, 700);
      return { ...base, plate: 1, blur: ee < 2980, cam: [lerp(1.6, 1, out(p)), 0, lerp(6, 0, out(p))] };
    }
    const grow = out(u(sc, 0, 500)), f = out(u(sc, 750, 2000));
    const sc2: Scene = { ...base, plate: 1, shape: { grow, open: 1, kind: 'goal' }, landed: f >= 1 };
    if (sc >= 750) sc2.ball = { x: lerp(g.cx - 4, land[0], f), y: lerp(158, land[1], f) - Math.sin(f * Math.PI) * 10, r: lerp(4.5, 1.2, f) };
    if (goal && sc >= 2750) sc2.shape = { grow, open: 1 - Math.sin(ease(u(sc, 2750, 300)) * Math.PI) * 0.6, kind: 'goal' };
    return sc2;
  }

  if (way === 'pitch') {
    const done = buildUp(3 * LEG);
    if (inEnter) {
      const b = buildUp(ee), p = ease(u(ee, 1680, 900));
      return { ...base, cam: [lerp(1, 1.9, p), 0, lerp(0, -30, p)], figs: b.figs, line: b.line, ball: { x: b.ball[0], y: b.ball[1], r: 0.9 } };
    }
    const grow = out(u(sc, 0, 600)), f = out(u(sc, 600, 2200)), bt = ease(u(sc, 2800, 380));
    const s: Scene = { ...base, cam: [1.9, 0, -30], figs: done.figs, line: done.line, shape: { grow, open: 1, kind: 'goal' }, landed: sc >= 2800, ball: { x: 47, y: 109, r: 0.9 } };
    if (sc >= 600) s.ball = { x: lerp(47, land[0], f), y: lerp(109, land[1], f) - Math.sin(f * Math.PI) * 6, r: 0.9 + Math.sin(f * Math.PI) * 0.5 };
    if (sc >= 2800) s.ball = { x: land[0] + bt * 0.8, y: land[1] - Math.abs(Math.sin(bt * Math.PI * 2)) * 1.6 * (1 - bt), r: 0.9 };
    return s;
  }

  // Their chance, from behind your net: your shape is your keeper's reach.
  const filter = settled ? FINISH_GRADE : 'saturate(.7) hue-rotate(-10deg)';
  const ap = ease(u(ee, 0, 2400));
  const figs: Fig[] = [
    { team: 'them', pose: 'run', x: lerp(14, 30, ap), y: lerp(62, 84, ap), s: 1.1 },
    { team: 'them', pose: 'run', x: lerp(78, 62, ap), y: lerp(58, 82, ap), s: 1.1 },
    { team: 'them', pose: 'jump', x: lerp(46, 44, ap), y: lerp(50, 76, ap), s: 1.2 },
  ];
  const cam: [number, number, number] = inEnter ? [lerp(1.25, 1, out(u(ee, 0, 1200))), 0, lerp(4, 0, out(u(ee, 0, 1200)))] : [1, 0, 0];
  if (inEnter) return { ...base, filter, cam, figs, shape: { grow: out(u(ee, 1200, 700)), open: 1, kind: 'keep' } };
  const f = out(u(sc, 400, 1800));
  const s: Scene = { ...base, filter, cam, figs, shape: { grow: 1, open: 1, kind: 'keep' }, landed: f >= 1 };
  if (sc >= 400) s.ball = { x: lerp(g.cx + 10, land[0], f), y: lerp(g.cy - 40, land[1], f) - Math.sin(f * Math.PI) * 6, r: lerp(1, 3.2, f) };
  if (f >= 1 && shot?.ok) s.figs = [...figs, { team: 'gk', pose: 'dive', x: land[0], y: land[1] + 5, s: 1 }];
  if (goal && sc >= 2200) s.shape = { grow: 1, open: 1 - Math.sin(ease(u(sc, 2200, 300)) * Math.PI) * 0.6, kind: 'keep' };
  return s;
}

// ---- the markup ----
const pts = (p: Pt[]) => p.map((q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}`).join(' ');
const sprite = (team: string, pose: string) => paintingUrl(`fb-live-player-${team}-${pose}`);

function Shape({ c, way, grow, open, kind }: { c: ChanceEvent; way: Way; grow: number; open: number; kind: string }) {
  const g = GOAL[way];
  const map = (p: Pt[], k = 1): string => pts(p.map(([x, y]) => [g.cx + x * k * g.rx, g.cy + y * k * g.ry] as Pt));
  const own = polygon(radii(c.values, c.side));
  return (
    <g className={`sw-shape ${kind}`}>
      <polygon className="sw-rim" points={map(hexagon(1))} />
      <polygon className="sw-rim r2" points={map(hexagon(0.5))} />
      <polygon className="sw-fill" points={map(own, Math.max(0.01, grow))} opacity={open} />
    </g>
  );
}

function Figure({ f }: { f: Fig }) {
  const href = sprite(f.team, f.pose);
  const box = f.team === 'gk' ? { x: -8, y: -9, width: 16, height: 9 } : { x: -3.6, y: -9, width: 7.2, height: 9 };
  return (
    <g className={`sw-pl ${f.team}`} transform={`translate(${f.x.toFixed(2)} ${f.y.toFixed(2)}) scale(${f.s.toFixed(3)})`}>
      <ellipse className="sw-ring" cx={0} cy={0.4} rx={2.4} ry={0.8} />
      {href && <image href={href} {...box} preserveAspectRatio="xMidYMax meet" />}
    </g>
  );
}

const WORD = { us: ['GOAL', 'orange'], theirs: ['THEIR GOAL', 'rose'], stopped: ['STOPPED', 'mint'], miss: ['SAVED', 'pearl'] } as const;
export function verdictWord(c: Pick<ChanceEvent, 'side' | 'ok' | 'kept'>): readonly [string, string] {
  if (c.side === 'atk') return c.ok ? WORD.us : WORD.miss;
  return c.ok ? WORD.stopped : WORD.theirs;
}

interface StageProps {
  c: ChanceEvent; stage?: Stage; phase: StagePhase; shot?: StageShot; k: number;
  /** The caller's own picture (today's Pitch), drawn when there is no stage. */
  fallback: ReactNode; onWord?: (inShape: boolean | null) => void; onFail?: (id: string) => void;
}

export function ChanceStage({ c, stage, phase, shot, k, fallback, onWord, onFail }: StageProps): ReactNode {
  const [clock, setClock] = useState({ phase, k, ms: 0 });
  const e = clock.phase === phase && clock.k === k ? clock.ms : 0;
  const limit = phase === 'enter' ? ENTER_MS : phase === 'shot' || phase === 'shot2' ? SHOT_MS : 0;
  const goal = !!shot && (c.side === 'atk' ? shot.ok : !shot.ok);
  const scene = stage ? sceneAt(stage.way, phase, e, shot, goal) : undefined;
  useEffect(() => {
    if (!limit) return;
    let raf = 0;
    const t0 = performance.now();
    const f = (now: number) => { const ms = Math.max(0, Math.min(limit, now - t0)); setClock({ phase, k, ms }); if (ms < limit) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [phase, k, limit]);
  const landed = Boolean(scene?.landed) && (phase === 'shot' || phase === 'shot2');
  const ok = shot?.ok;
  useEffect(() => {
    if (!landed || ok === undefined) return;
    onWord?.(ok);
    return () => onWord?.(null);
  }, [landed, ok]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!stage || !scene) return fallback;

  const plates = stage.plates;
  const [word, tone] = verdictWord(c);
  const pose = scene.cam;
  return (
    <div className={`swoop swoop-${stage.way}`} data-way={stage.way} data-art={plates.join(' ')} aria-hidden="true">
      <div className="sw-cam">
        <div className="sw-plate" style={{ ['--fy' as string]: FOCUS[stage.way], transformOrigin: `50% ${FOCUS[stage.way] * 100}%`, transform: `translate(${pose[1]}%, ${pose[2]}%) scale(${pose[0]})`, filter: scene.blur ? 'blur(6px)' : scene.filter || undefined }}>
          {plates.map((id, i) => {
            const e0 = ART[id];
            const on = i === (scene.plate === 0 ? 0 : plates.length - 1);
            return <img key={id} className="sw-img" src={paintingUrl(id) ?? undefined} width={e0?.w} height={e0?.h} alt="" style={{ opacity: on ? 1 : 0 }} onError={() => onFail?.(id)} />;
          })}
          <svg className="sw-ovl" viewBox="0 0 90 160">
            {scene.shape && <Shape c={c} way={stage.way} {...scene.shape} />}
            {scene.line.length > 1 && <polyline className="sw-move" points={pts(scene.line)} />}
            {scene.figs.map((f, i) => <Figure key={i} f={f} />)}
            {scene.ball && <circle className="sw-ball" cx={scene.ball.x} cy={scene.ball.y} r={scene.ball.r} />}
          </svg>
        </div>
      </div>
      {phase === 'result' && <div key={k} className={`sw-pop ${tone}`} role="presentation">{word}</div>}
    </div>
  );
}
