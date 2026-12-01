// The pack walkout (Phase 4, board 16 "the walkout, redone"), ported one to one: the pack charges and breaks into light that
// pours down the tunnel, the mouth floods with the best item's colour, the set and then the rarity are spelled out, a card back
// walks out of the light and turns over, then the rest stamp in. A tap while it runs skips to the end; it never restarts.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ALBUM_CARDS } from '../../../football/content/album';
import { loanById } from '../../../football/globe/loans';
import { BOOSTS } from '../../../football/content/packs';
import { PACK_WRAP, TUNNEL } from '../../../football/art/cardArt';
import { INK, heroOf, tierOfItem, walkWords } from '../../../football/tree/walkout';
import type { PackItem } from '../../../football/tree/types';
import { Painting } from '../../../ui/Painting';
import { Viewable, openCard } from '../../../ui/CardViewer';
import { AlbumCardFace, itemView } from './PackScreens';
import { LoanCard } from '../world/WorldScreens';

const BACK = 'fb-back-beams';
const ST = ['s1', 's1b', 's2', 's3', 's4', 's5', 's6'];
const END = ST.length;

interface Particle { x: number; y: number; r: number; h: number; l: number; life: number; update: (p: Particle) => void }

/** The word and the colour of a rest tile: its kind, its title, and the ink round it. */
function tileOf(it: PackItem): { kind: string; title: string; ink: string } {
  if (it.kind === 'album') {
    const c = ALBUM_CARDS.find((x) => x.id === it.id);
    return { kind: 'Album', title: c?.title ?? 'Album card', ink: INK[tierOfItem(it) ?? 'bronze'] || '#ff7ad9' };
  }
  if (it.kind === 'loan') return { kind: 'Loan', title: (it.id && loanById(it.id)?.name) || 'Loan player', ink: '#ff8a3d' };
  if (it.kind === 'boost') return { kind: 'Boost', title: BOOSTS.find((b) => b.id === it.id)?.name ?? 'Boost', ink: '#ff8a3d' };
  return { kind: 'Research', title: `+${it.n ?? 0} research`, ink: '#8fdcb6' };
}

/** The card that walks out: the hero's own face. A boost or research cannot be the hero by the rules, so its panel is a plain one. */
function Hero({ it }: { it: PackItem }) {
  if (it.kind === 'album') {
    const c = ALBUM_CARDS.find((x) => x.id === it.id);
    if (c) return <AlbumCardFace card={c} fill />;
  }
  if (it.kind === 'loan') {
    const d = it.id ? loanById(it.id) : undefined;
    if (d) return <LoanCard loan={d} fill />;
  }
  const t = tileOf(it);
  return <div className="cp-wk-panel" style={{ '--ink': t.ink } as CSSProperties}><span>{t.kind}</span><b>{t.title}</b></div>;
}

export function Walkout({ items, onDone, ended = false }: { items: PackItem[]; onDone: () => void; ended?: boolean }) {
  // beat: how many of s1, s1b, s2 … s6 are on. `ended` renders the end state straight away.
  const [beat, setBeat] = useState(ended ? END : 1);
  const [running, setRunning] = useState(!ended);
  const [done, setDone] = useState(ended);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const skip = useRef<() => void>(() => {});

  useEffect(() => {
    const el = root.current, cv = canvas.current, cx = cv?.getContext('2d');
    if (!el || !cv || !cx) return;
    let P: Particle[] = [], raf = 0, T: ReturnType<typeof setTimeout>[] = [], over = ended;
    const size = () => { const d = devicePixelRatio || 1; cv.width = el.clientWidth * d; cv.height = el.clientHeight * d; cx.setTransform(d, 0, 0, d, 0, 0); };
    size();
    window.addEventListener('resize', size);
    const loop = () => {
      const w = el.clientWidth, h = el.clientHeight;
      cx.clearRect(0, 0, w, h); cx.globalCompositeOperation = 'lighter';
      P = P.filter((p) => p.life > 0);
      for (const p of P) { p.update(p); cx.fillStyle = `hsla(${p.h},100%,${p.l}%,${Math.min(1, p.life / 20)})`; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); }
      raf = P.length ? requestAnimationFrame(loop) : 0;
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const dissolve = () => {
      size();
      const w = el.clientWidth, h = el.clientHeight, pw = w * .46, ph = pw * 1.4, x0 = w / 2 - pw / 2, y0 = h * .48 - ph / 2, mx = w / 2, my = h * .47;
      for (let i = 0; i < 220; i++) {
        const sx = x0 + Math.random() * pw, sy = y0 + Math.random() * ph, cxp = sx + (Math.random() - .5) * w * .9, cyp = sy - Math.random() * h * .25, d = Math.random() * 18 | 0, dur = 40 + Math.random() * 30;
        let t = -d;
        P.push({ x: sx, y: sy, r: .8 + Math.random() * 2.2, h: Math.random() * 360, l: 70 + Math.random() * 20, life: dur + d + 10, update(p) {
          t++; p.life--; if (t < 0) return;
          const k = Math.min(1, t / dur), e = k * k * (3 - 2 * k), u = 1 - e;
          p.x = u * u * sx + 2 * u * e * cxp + e * e * (mx + (Math.random() - .5) * 14);
          p.y = u * u * sy + 2 * u * e * cyp + e * e * (my + (Math.random() - .5) * 14);
          if (k >= 1) p.life = Math.min(p.life, 8);
        } });
      }
      go();
    };
    const sparks = () => {
      size();
      const w = el.clientWidth, h = el.clientHeight, ox = w / 2, oy = h * .45;
      for (let i = 0; i < 110; i++) {
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 6;
        let vx = Math.cos(a) * s, vy = Math.sin(a) * s - 1.5;
        P.push({ x: ox, y: oy, r: .8 + Math.random() * 2, h: Math.random() * 360, l: 72, life: 50 + Math.random() * 45, update(p) { p.x += vx; p.y += vy; vx *= .97; vy = vy * .97 + .11; p.life--; } });
      }
      go();
    };
    const stop = () => { T.forEach(clearTimeout); T = []; P = []; if (raf) cancelAnimationFrame(raf); raf = 0; cx.clearRect(0, 0, el.clientWidth, el.clientHeight); };
    const finish = () => { if (over) return; over = true; stop(); setBeat(END); setRunning(false); setDone(true); };
    skip.current = finish;
    const at = (ms: number, f: () => void) => { T.push(setTimeout(f, ms)); };
    if (!ended) {
      at(900, () => { setBeat(2); dissolve(); }); at(1500, () => setBeat(3)); at(2300, () => setBeat(4));
      at(3400, () => setBeat(5)); at(4500, () => setBeat(6)); at(4880, sparks); at(5350, () => setBeat(7)); at(6400, () => setRunning(false));
    }
    return () => { over = true; stop(); window.removeEventListener('resize', size); skip.current = () => {}; };
  }, [ended]);

  const hi = heroOf(items), hero = items[hi];
  const rest = items.filter((_, i) => i !== hi);
  const over = beat >= END;
  const words = hero ? walkWords(hero) : undefined;
  const ink = words ? INK[words.tier] : '';
  const cls = ['cp-wk', running && 'cp-run', done && 'cp-done', ink && 'cp-wk-fixed', ...ST.slice(0, beat).map((s) => `cp-${s}`)].filter(Boolean).join(' ');
  const heroView = hero && over ? itemView(hero) : null;
  const finishBtn = over && (
    <button type="button" className="k-act kb-gold cp-wk-done" style={{ '--n': rest.length } as CSSProperties} onClick={(e) => { e.stopPropagation(); onDone(); }}>Done</button>
  );

  return (
    <div ref={root} className={cls} style={ink ? ({ '--cp-ink': ink } as CSSProperties) : undefined} role="dialog" aria-label="Opening the pack" onClick={() => { if (running) skip.current(); }}>
      <div className="cp-wk-cam"><Painting id={TUNNEL} className="cp-wk-tun" eager /></div>
      <div className="cp-wk-mouth" />
      <canvas ref={canvas} className="cp-wk-fx" />
      <Painting id={PACK_WRAP} className="cp-wk-pack" eager />
      {words && (
        <div className="cp-wk-hints">
          <span className="cp-wk-h1">{words.set}</span>
          <b className="cp-wk-h2" role="img" aria-label={words.rarity}>{[...words.rarity].map((c, i) => <i key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{c}</i>)}</b>
        </div>
      )}
      {hero && (
        <div className="cp-wk-card" {...(heroView ? { role: 'button', tabIndex: 0, 'aria-label': `${heroView.label}. Open full screen`, onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); openCard(heroView); }, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCard(heroView); } } } : {})}>
          <div className="cp-wk-in">
            <div className="cp-wk-back"><Painting id={BACK} eager /></div>
            <div className="cp-wk-front"><Hero it={hero} /></div>
          </div>
        </div>
      )}
      <div className="cp-wk-rest">
        {rest.map((it, i) => {
          const t = tileOf(it), view = over ? itemView(it) : null;
          const style = { '--ink': t.ink, '--i': i } as CSSProperties;
          const body = <><span>{t.kind}</span><b>{t.title}</b></>;
          return view ? <Viewable key={i} view={() => itemView(it)!} className="cp-wk-wr" style={style}>{body}</Viewable> : <div key={i} className="cp-wk-wr" style={style}>{body}</div>;
        })}
      </div>
      <p className="cp-wk-tap">Tap to skip</p>
      {finishBtn}
    </div>
  );
}
