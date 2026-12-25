import { useEffect, useRef, useState } from 'react';
import { ease, loop, painter, RINGS, ringColour } from './shader';
import { useRedraw } from './useRedraw';

const RADII = [100, 81, 62, 43];

export interface DialRing {
  label: string;
  /** 0 to 1. */
  progress: number;
  closed: boolean;
  /** Hex colour. */
  colour: string;
  /** The ring's value in words, for screen readers. */
  text: string;
}

/**
 * Four rings drawn in light (outer first). `solo` opens one ring to full size and lets the others go.
 * The flat drawing underneath is what shows where WebGL is missing or taken away; a tick on a closed ring means closed
 * without relying on colour.
 */
export function Dial({ rings, solo = -1, className }: { rings: DialRing[]; solo?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [lit, setLit] = useState(false);
  const want = useRef({ rings, solo, wake: (_: number) => {} });
  want.current.rings = rings;
  want.current.solo = solo;
  const redraw = useRedraw(ref);
  useEffect(() => {
    const paint = ref.current && painter(ref.current, RINGS, true);
    if (!paint) return;
    setLit(true);
    const target = () => {
      const { rings, solo } = want.current;
      return {
        v: [0, 1, 2, 3].map((i) => Math.min(1, rings[i]?.progress ?? 0)),
        w: RADII.map((r, i) => (solo < 0 ? r : i === solo ? 108 : 20)),
        z: [0, 1, 2, 3].map((i) => (solo < 0 || i === solo ? 1 : 0)),
      };
    };
    let now: { v: number[]; w: number[]; z: number[] } = { ...target(), v: [0, 0, 0, 0] };
    const run = loop((time, dt) => {
      const to = target(), k = 1 - Math.exp(-dt * 6.5);
      now = { v: ease(now.v, to.v, 1 - Math.exp(-dt * 4.5)).map((v, i) => (Math.abs(v - to.v[i]) < 0.0015 ? to.v[i] : v)), w: ease(now.w, to.w, k), z: ease(now.z, to.z, k) };
      paint(Math.min(2, devicePixelRatio || 1), { T: time, V: now.v, W: now.w, Z: now.z, A: [0, 0, 0, 0], L: [-0.4, 0.6], Q: want.current.rings.flatMap((r) => ringColour(r.colour)) });
    });
    want.current.wake = run.wake;
    return () => { run.stop(); setLit(false); };
  }, [redraw]);
  useEffect(() => want.current.wake(3), [rings.map((r) => r.progress).join(), solo]);
  return (
    <div className={`lk-dial${lit ? ' lit-gl' : ''}${className ? ` ${className}` : ''}`}>
      <svg viewBox="0 0 260 260" role="img" aria-label={`Four rings: ${rings.map((r) => `${r.label} ${r.text}${r.closed ? ', closed' : ''}`).join('; ')}`}>
        {Array.from({ length: 72 }, (_, i) => {
          const a = (i * 5 * Math.PI) / 180, l = i % 6 ? 5 : 10;
          const x = (r: number) => (130 + r * Math.sin(a)).toFixed(1), y = (r: number) => (130 - r * Math.cos(a)).toFixed(1);
          return <path key={i} d={`M${x(117)} ${y(117)}L${x(117 + l)} ${y(117 + l)}`} stroke={i % 6 ? '#7b8c99' : '#f7f6ec'} strokeWidth={i % 6 ? 1.5 : 2.6} />;
        })}
        {rings.map((ring, i) => {
          if (solo >= 0 && solo !== i) return null;
          const r = solo === i ? 108 : RADII[i], len = 2 * Math.PI * r, f = Math.min(1, ring.progress);
          return (
            <g key={ring.label}>
              <g className="lk-flat">
                <circle cx="130" cy="130" r={r} fill="none" stroke={ring.colour} strokeOpacity=".22" strokeWidth="15" />
                {f > 0.005 && <circle cx="130" cy="130" r={r} fill="none" stroke={ring.colour} strokeWidth="15" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - f)} transform="rotate(-90 130 130)" />}
              </g>
              {ring.closed && <path d={`M125 ${130 - r}l3.5 3.6 6.5-7`} stroke="#0c151e" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            </g>
          );
        })}
      </svg>
      <canvas ref={ref} aria-hidden="true" />
    </div>
  );
}
