import { useEffect, useRef } from 'react';
import { deep, ease, flashColour, GLOW, loop, painter } from './shader';

export interface Aim {
  /** Two hex colours: the light and its second pool. */
  c: string;
  d?: string;
  /** Where the light sits, in page widths. */
  at?: [number, number];
  power?: number;
}
export const HOME_AIM: Aim = { c: '#8fe6c8', d: '#6c8cff' };

/** The living light behind a page. It eases to each new aim; `flash` (a colour and a count) sends a ring of light out. */
export function Light({ aim = HOME_AIM, flash }: { aim?: Aim; flash?: { colour: string; n: number } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef({ aim, f: 0, fc: [1, 0.8, 0.4], wake: (_: number) => {} });
  state.current.aim = aim;
  useEffect(() => {
    const paint = ref.current && painter(ref.current, GLOW, false);
    if (!paint) return;
    const want = () => {
      const a = state.current.aim;
      return { c: deep(a.c), d: deep(a.d ?? HOME_AIM.d!), at: a.at ?? [0.5, 0.6], b: a.power ?? 1 };
    };
    let now = want();
    const run = loop((time, dt) => {
      const s = state.current, to = want(), k = 1 - Math.exp(-dt * 3.2);
      now = { c: ease(now.c, to.c, k), d: ease(now.d, to.d, k), at: ease(now.at, to.at, k) as [number, number], b: now.b + (to.b - now.b) * k };
      if (s.f > 0) { s.f += dt / 1.5; if (s.f >= 1) s.f = 0; }
      paint(0.5, { T: time, CC: now.c, DD: now.d, L: now.at, B: now.b, F: s.f ? 1 - (1 - s.f) ** 2 : 0, FC: s.fc });
    });
    state.current.wake = run.wake;
    return run.stop;
  }, []);
  const key = `${aim.c}${aim.d}${aim.at}${aim.power}`;
  useEffect(() => state.current.wake(1.6), [key]);
  useEffect(() => {
    if (!flash?.n) return;
    state.current.f = 0.001;
    state.current.fc = flashColour(flash.colour);
    state.current.wake(1.6);
  }, [flash?.n]);
  return <canvas ref={ref} className="lk-sky" aria-hidden="true" />;
}
