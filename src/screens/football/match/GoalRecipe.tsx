// The goal recipe (board 10's goal demo, board 14's goal in type): a camera push on the painting, the word rising
// letter by letter with an overshoot pop and an ink sweep, the score digit turning over, canvas confetti in club
// colours. Their goal is slower, in rose, and the painting dims. A last-minute winner opens with a pink LATE WINNER
// beat first (call 5). One component so the frozen call (task 6) can reuse it. All timing is CSS (goal-recipe.css);
// nothing here reads reduced-motion, by the owner's standing rule.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Painting } from '../../../ui/Painting';
import type { MomentPaint } from './MomentArt';
import '../../../styles/goal-recipe.css';

export const RECIPE_INKS = { us: '#ff8a3d', them: '#e79a9a', late: '#f4aedb' } as const;
/** How long each beat plays, ms: the push is 2.6 s, the word lands by about 1.5 s, the confetti falls by about 3.5 s. */
export const RECIPE_MS = { us: 3800, them: 4800, late: 1700 } as const;
export const CONFETTI_AT = 950;

export interface GoalRecipeProps {
  art: MomentPaint;
  /** Their goal: slower, rose, the painting dims, no confetti. */
  theirs?: boolean;
  /** Our goal at minute 88 or later that wins it: a pink LATE WINNER beat comes first. */
  late?: boolean;
  minute: number;
  /** Short names for the score bug, Brabo first. */
  names: [string, string];
  /** Brabo are away: the chip reads home-first, so the opponent's name and digit come first. The digit that turns is still the scorer's. */
  away?: boolean;
  /** The score before and after the goal, Brabo first. */
  from: [number, number];
  to: [number, number];
  /** Club colours for the confetti. */
  colours?: string[];
  /** A line under the word (the scorer's line). */
  line?: string;
  onDone?: () => void;
}

function Failed({ on }: { on: () => void }) {
  useEffect(on, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Board 10's burst: 140 pieces thrown up from the foot, gravity, spin, fading. */
function confetti(c: HTMLCanvasElement, colours: string[]): () => void {
  const x = c.getContext('2d');
  if (!x) return () => {};
  const dpr = window.devicePixelRatio || 1;
  const r = c.getBoundingClientRect();
  c.width = r.width * dpr; c.height = r.height * dpr;
  const P = Array.from({ length: 140 }, (_, i) => ({
    x: c.width * (0.2 + Math.random() * 0.6), y: c.height * 0.95, vx: (Math.random() - 0.5) * 10 * dpr, vy: -(8 + Math.random() * 12) * dpr,
    r: (2 + Math.random() * 4) * dpr, c: colours[i % colours.length], a: Math.random() * 6, life: 1,
  }));
  let raf = 0;
  const f = () => {
    x.clearRect(0, 0, c.width, c.height);
    let alive = 0;
    for (const p of P) {
      p.vy += 0.35 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += 0.2; p.life -= 0.008;
      if (p.life <= 0) continue;
      alive++;
      x.globalAlpha = Math.max(0, p.life); x.fillStyle = p.c;
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); x.restore();
    }
    if (alive) raf = requestAnimationFrame(f);
  };
  raf = requestAnimationFrame(f);
  return () => cancelAnimationFrame(raf);
}

export function GoalRecipe({ art, theirs, late, minute, names, away, from, to, colours = [RECIPE_INKS.us, '#c2b2ff', '#ffffff'], line, onDone }: GoalRecipeProps) {
  const [gone, setGone] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lead = late && !theirs ? RECIPE_MS.late : 0;
  const word = theirs ? 'THEIRS' : 'GOAL';
  const total = lead + (theirs ? RECIPE_MS.them : RECIPE_MS.us);
  const end = () => { setGone(true); onDone?.(); };
  useEffect(() => {
    const t = setTimeout(end, total);
    const c = canvas.current;
    let stop = () => {};
    const b = !theirs && c ? setTimeout(() => { stop = confetti(c, colours); }, lead + CONFETTI_AT) : undefined;
    return () => { clearTimeout(t); if (b) clearTimeout(b); stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (gone) return null;
  const side = theirs ? 1 : 0;
  const style = { '--ink': theirs ? RECIPE_INKS.them : RECIPE_INKS.us, '--late': RECIPE_INKS.late, '--t0': `${lead / 1000}s`, '--end': `${total / 1000}s` } as CSSProperties;
  return (
    <div className={['grec', theirs ? 'them' : 'us', art.backdrop && 'dimmed'].filter(Boolean).join(' ')} style={style} role="img" aria-label={`${theirs ? 'They score' : 'Goal'}, ${minute} minutes, ${to[0]} ${to[1]}`} onClick={end} data-art={art.id}>
      <div className="gr-cam"><Painting id={art.id} className="gr-img" eager fallback={<Failed on={end} />} /></div>
      {!theirs && <canvas ref={canvas} className="gr-fx" aria-hidden="true" />}
      <div className="gr-shade" aria-hidden="true" />
      {late && !theirs && <div className="gr-late" aria-hidden="true"><b>LATE WINNER</b><i /></div>}
      <div className="gr-top" aria-hidden="true">
        <div className="gr-bug">
          <b>{names[away ? 1 : 0]}</b>
          <span className="gr-sc">
            {(away ? [1, 0] : [0, 1]).map((k) => (
              <span key={k} className={`gr-d ${k === side ? 'turns' : ''}`}><i>{from[k]}</i>{k === side && <i>{to[k]}</i>}</span>
            ))}
          </span>
          <b>{names[away ? 0 : 1]}</b>
          <small>{minute}′</small>
        </div>
      </div>
      <div className="gr-bot" aria-hidden="true">
        <div className="gr-kin">{word.split('').map((ch, n) => <span key={n} style={{ '--i': n } as CSSProperties}>{ch}</span>)}</div>
        <i className="gr-sweep" />
        {line && <p className="gr-who">{line}</p>}
      </div>
    </div>
  );
}
