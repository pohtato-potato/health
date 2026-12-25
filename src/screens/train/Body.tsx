// The body on Train: flat shapes, lit the "Current" way over them (board 5). The flat figure stays where
// there is no WebGL, and with reduced motion the light is drawn once and holds still.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { loop, painter, flashColour } from '../../look/shader';
import { useRedraw } from '../../look/useRedraw';
import type { MuscleId } from '../../domain/types';
import { SHAPES } from './atlas';

export type MuscleSets = Partial<Record<MuscleId, number>>;

const MUSCLE: Record<string, MuscleId> = { chest: 'chest', biceps: 'biceps', triceps: 'triceps', forearm: 'forearms', abs: 'abs', quadriceps: 'quads', hamstring: 'hamstrings', gluteal: 'glutes', calves: 'calves', trapezius: 'upper-back', 'upper-back': 'lats' };
const NAMES: Record<string, string> = { deltoids: 'Shoulders', chest: 'Chest', biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms', abs: 'Abs', quadriceps: 'Quads', hamstring: 'Hamstrings', gluteal: 'Glutes', calves: 'Calves', trapezius: 'Upper back', 'upper-back': 'Lats' };

/** Cobalt, from none to most. */
export const SCALE = ['#25334f', '#24479c', '#2f6bff', '#82b4ff', '#f1f7ff'];
export const SCALE_WORDS = ['0', '1–2', '3–5', '6–8', '9+'];
export const step = (n: number) => (n >= 9 ? 4 : n >= 6 ? 3 : n >= 3 ? 2 : n > 0 ? 1 : 0);

const setsOf = (sets: MuscleSets, key: string, side: 'Front' | 'Back') =>
  key === 'deltoids' ? Math.max(sets['side-delts'] ?? 0, sets[side === 'Front' ? 'front-delts' : 'rear-delts'] ?? 0) : MUSCLE[key] ? sets[MUSCLE[key]] ?? 0 : 0;

const BODY = `precision highp float;uniform vec2 R,L;uniform vec3 Q;uniform float T;uniform sampler2D C,H;
void main(){vec2 u=gl_FragCoord.xy/R;u.y=1.-u.y;vec4 c=texture2D(C,u);vec4 h=texture2D(H,u);float a=c.a,q=h.b;float d=length(u-L),at=1./(1.+d*d*5.);
 float beat=.90+.10*sin(T*1.6+u.y*5.);float bloom=h.g*h.g*1.5*beat;
 float run=pow(.5+.5*sin(u.y*46.-T*2.6+sin(u.x*30.)*.9),3.);vec3 k=c.rgb*(.42+.42*at)+Q*run*smoothstep(.02,.5,q)*.75+vec3(1.)*run*run*q*.30;
 vec3 o=k*a+Q*bloom*(1.-a)*.85;gl_FragColor=vec4(o,max(a,min(1.,bloom*.55)));}`;

/** The colour of each muscle, and a blurred copy of how much it did, for the glow around it. */
function textures(sets: MuscleSets): [HTMLCanvasElement, ImageData] | null {
  const make = (w: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = w;
    const x = c.getContext('2d', { willReadFrequently: true });
    x?.scale(w / 1448, w / 1448);
    return x;
  };
  const n = 512, a = make(1024), h = make(n);
  if (!a || !h) return null;
  h.fillStyle = '#000';
  h.fillRect(0, 0, 1448, 1448);
  for (const { key, side, paths } of SHAPES) {
    const s = step(setsOf(sets, key, side));
    a.fillStyle = SCALE[s];
    h.fillStyle = `rgb(0,0,${Math.round([0, 0.22, 0.45, 0.72, 1][s] * 255)})`;
    for (const d of paths) {
      const p = new Path2D(d);
      a.fill(p);
      h.fill(p);
    }
  }
  const data = h.getImageData(0, 0, n, n);
  let u = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) u[i] = data.data[i * 4 + 2];
  const r = 8;
  for (let pass = 0; pass < 6; pass++) {
    const down = pass % 2 === 1, out = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const at = (j: number) => u[down ? j * n + i : i * n + j];
      for (let j = 0; j < r; j++) s += at(j);
      for (let j = 0; j < n; j++) {
        if (j + r < n) s += at(j + r);
        if (j - r - 1 >= 0) s -= at(j - r - 1);
        out[down ? j * n + i : i * n + j] = s / (2 * r + 1);
      }
    }
    u = out;
  }
  for (let i = 0; i < n * n; i++) {
    data.data[i * 4] = 0;
    data.data[i * 4 + 1] = u[i];
    data.data[i * 4 + 3] = 255;
  }
  return [a.canvas, data];
}

export function Flat({ fill, label, className }: { fill: (key: string, side: 'Front' | 'Back') => string; label?: string; className?: string }) {
  return (
    <svg viewBox="0 0 1448 1448" className={className} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {SHAPES.map(({ side, key, paths }) => (
        <g key={`${side}-${key}`} fill={fill(key, side)}>
          {paths.map((d, i) => <path key={i} d={d} />)}
        </g>
      ))}
    </svg>
  );
}

const count = (n: number) => (n ? `${n} ${n === 1 ? 'set' : 'sets'}` : 'no sets yet');

/** This week's body. Touch a muscle and it says its name and sets. */
export function BodyFigure({ sets, total, label }: { sets: MuscleSets; total: number; label: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const svg = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false);
  const [touched, setTouched] = useState<string | null>(null);
  const light = useRef<[number, number] | null>(null);
  const key = JSON.stringify(sets);
  const redraw = useRedraw(cv);
  useEffect(() => {
    const el = cv.current;
    if (!el || typeof Path2D === 'undefined') return;
    const tex = textures(sets);
    const paint = tex && painter(el, BODY, true);
    if (!tex || !paint) return;
    const gl = el.getContext('webgl')!;
    const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram;
    tex.forEach((source, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    });
    gl.uniform1i(gl.getUniformLocation(program, 'C'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'H'), 1);
    const run = loop((time) => {
      paint(Math.min(2, window.devicePixelRatio || 1), { T: time, Q: flashColour('#2f6bff'), L: light.current ?? [0.5 + 0.42 * Math.sin(time * 0.32), 0.35 + 0.28 * Math.cos(time * 0.23)] });
      setLit(true);
    });
    return () => { run.stop(); setLit(false); };
  }, [key, redraw]);
  const under = (e: PointerEvent) => {
    const box = svg.current!.getBoundingClientRect();
    light.current = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
    const hit = (document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.tagName === 'path' && svg.current!.contains(el)) as SVGPathElement | undefined)?.parentElement?.getAttribute('data-m');
    setTouched(hit ?? null);
  };
  const [name, side] = touched?.split('|') ?? [];
  return (
    <>
      <div ref={svg} className={`tl-bodybox${lit ? ' lit' : ''}`} role="img" aria-label={label} onPointerDown={under} onPointerMove={under}>
        <svg viewBox="0 0 1448 1448" aria-hidden="true">
          {SHAPES.map(({ side, key, paths }) => (
            <g key={`${side}-${key}`} data-m={NAMES[key] ? `${key}|${side}` : undefined} fill={SCALE[step(setsOf(sets, key, side))]}>
              {paths.map((d, i) => <path key={i} d={d} />)}
            </g>
          ))}
        </svg>
        <canvas ref={cv} aria-hidden="true" />
      </div>
      <p className="tl-mus" role="status">{name ? `${NAMES[name]}, ${count(setsOf(sets, name, side as 'Front' | 'Back'))}` : `${total} ${total === 1 ? 'set' : 'sets'} this week`}</p>
    </>
  );
}
