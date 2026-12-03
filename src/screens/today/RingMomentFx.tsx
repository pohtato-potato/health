import { useLayoutEffect, useState, type AnimationEvent } from 'react';
import { RING_INK, RING_WORD } from '../../domain/ringMoments';
import type { PlayingMoment } from './useRingMoment';

const sparks = (n: number, reach: number) =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    const d = reach + (k % 3) * 26;
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, k };
  });

/** The one line a moment says. */
export const momentWord = (m: PlayingMoment): string => (m.kind === 'ring' ? `${RING_WORD[m.ring]} closed` : 'A perfect day');

/**
 * What a ring's closing does to the whole screen (art-led redesign, spec 3), over the painting and the page: the
 * ring's ink floods from the rings across the full screen and drains, a ripple runs out with sparks, and one line
 * says what happened ("Protein closed"; about 2 s). A perfect day is the same flood, then a gold wash and a gold
 * light over the land, and "A perfect day" in gold (about 3 s). The painting's own step in colour is Today's
 * scene (it reads `playing` too); the page settles to the small gold day glow afterwards.
 */
export function RingMomentFx({ playing, onDone }: { playing: PlayingMoment | null; onDone?: () => void }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    if (!playing) return;
    const r = document.querySelector('.td-ringfig')?.getBoundingClientRect();
    setAt(r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 180, y: 220 });
  }, [playing?.id]);
  if (!playing || !at) return null;
  return <MomentLayers playing={playing} at={at} onDone={onDone} />;
}

/** True once every layer's animation inside the moment has run to its end. */
export function layersFinished(root: Element): boolean {
  if (typeof root.getAnimations !== 'function') return true;
  const all = root.getAnimations({ subtree: true });
  return all.length > 0 && all.every((a) => a.playState === 'finished');
}

/** The moment's layers, given where the rings are on screen. */
export function MomentLayers({ playing, at, onDone }: { playing: PlayingMoment; at: { x: number; y: number }; onDone?: () => void }) {
  const perfect = playing.kind === 'perfect';
  const ink = playing.kind === 'ring' ? RING_INK[playing.ring] : RING_INK.kcal;
  const pos = { left: at.x, top: at.y };
  const word = momentWord(playing);
  const status = (
    <span className="sr-only" role="status">
      {playing.kind === 'ring' ? word : 'A perfect day. All the rings closed.'}
    </span>
  );
  // The line sits just under the rings and their count.
  const wordStyle = { left: '50%', top: at.y + 128 };
  // Ends on the last layer finishing, not on a clock: the layers start on first paint, which a busy page delays.
  const ended = (e: AnimationEvent<HTMLDivElement>) => {
    if (onDone && layersFinished(e.currentTarget)) onDone();
  };
  return (
    <div className={`rm-fx${perfect ? ' perfect' : ''}`} key={playing.id} data-moment={perfect ? 'perfect' : playing.ring} style={{ ['--rm-ink' as string]: ink, ['--rm-x' as string]: `${at.x}px`, ['--rm-y' as string]: `${at.y}px` }} onAnimationEnd={ended}>
      <i className="rm-flood" />
      {perfect && <i className="rm-goldwash" />}
      {perfect && <i className="rm-goldlight" />}
      <i className="rm-ripple" style={pos} />
      {perfect && <i className="rm-ripple late" style={pos} />}
      {sparks(perfect ? 24 : 14, perfect ? 90 : 70).map((s) => (
        <i key={s.k} className="rm-spark" style={{ ...pos, ['--dx' as string]: `${s.dx}px`, ['--dy' as string]: `${s.dy}px`, animationDelay: `${0.35 + (s.k % 3) * 0.08}s` }} />
      ))}
      <b className="rm-word" style={wordStyle}>{word}</b>
      {status}
    </div>
  );
}
