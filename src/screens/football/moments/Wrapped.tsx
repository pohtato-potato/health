// Season Wrapped (board 23, s23-wr1–wr3; Phase 3 call 10): the season recap deck, one slide at a time, tap to advance.
// A painted cover (the book for a promotion or a trophy, the programme otherwise), the season-end scene (relegated
// drains its colour), the three story cards (the record, the best axis, the moments and the gremlin's verdict), one
// painted slide per axis with the six bars growing in turn, then the quiet night. Every number is the season's own.
// A painting that will not load leaves the slide's own drawn gradient behind it, and the deck still works.
import { useState, type CSSProperties } from 'react';
import { tierName } from '../../../football/data/load';
import type { SeasonSummary } from '../../../football/seasonStory';
import { seasonArt, type SeasonScene } from '../../../football/art/matchArt';
import { habitFor } from '../../../football/squad';
import { AXES, type Axis } from '../../../football/types';
import { AXIS_INK } from '../../../ui/inks';
import { Gremlin } from '../Studio';
import { MomentLayer } from './Layer';
import { MomentBackdrop } from '../match/MomentArt';

export const WRAPPED_CARDS = ['The season', 'Your best axis', 'The moments'] as const;
export type Slide = { kind: 'cover' } | { kind: 'end' } | { kind: 'card'; card: 0 | 1 | 2 } | { kind: 'axis'; axis: Axis } | { kind: 'quiet' };
/** The whole deck in order. The three cards stay as they were, in the middle. */
export const deckOf = (_s?: SeasonSummary): Slide[] => [
  { kind: 'cover' }, { kind: 'end' }, { kind: 'card', card: 0 }, { kind: 'card', card: 1 }, { kind: 'card', card: 2 },
  ...AXES.map((axis): Slide => ({ kind: 'axis', axis })), { kind: 'quiet' },
];
/** The book for a promotion or a trophy won (or the league title); the programme for a normal season. */
export const wantsBook = (s: SeasonSummary): boolean => s.move === 'up' || s.pos === 1 || s.cups.some((c) => c.endsWith(': winners'));
export const outcomeOf = (s: SeasonSummary): 'promoted' | 'stayed' | 'relegated' => (s.move === 'up' ? 'promoted' : s.move === 'down' ? 'relegated' : 'stayed');
const OUT = {
  promoted: { word: 'Promoted', ink: '#ffb51c' }, // gold: earned
  stayed: { word: 'Stayed up', ink: '#8ab4ff' }, // pearl
  relegated: { word: 'Relegated', ink: '#ff5f7a' }, // rose
} as const;
/** The richer season inks: won, drawn, lost. */
const WDL = { W: '#2fe08a', D: '#8ab4ff', L: '#ff5f7a' } as const;
const ORD = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/** The slides themselves, without the layer they sit in. `start` picks the first slide shown. */
export function Wrapped({ s, onDone, start = 0 }: { s: SeasonSummary; onDone?: () => void; start?: number }) {
  const [i, setI] = useState(start);
  const deck = deckOf(s);
  const n = deck.length;
  const cur = deck[Math.min(i, n - 1)];
  const played = s.record.W + s.record.D + s.record.L;
  const forU = s.upsets.filter((u) => u.dir === 'for').length, agU = s.upsets.length - forU;
  const finish = s.pos ? `${ORD(s.pos)}${s.move === 'up' ? ', promoted' : s.move === 'down' ? ', relegated' : ''}` : 'Still playing';
  const cards = [
    <>
      <b className="wr-mega wr-slam fb-num" aria-label={`${s.record.W} won, ${s.record.D} drawn, ${s.record.L} lost`}>{s.record.W}–{s.record.D}–{s.record.L}</b>
      <p className="wr-lead">Won, drawn and lost in {tierName(s.tier)}, {played} {played === 1 ? 'match' : 'matches'} in all.</p>
      <dl className="wr-tiles">
        <div><dt>Finished</dt><dd>{finish}</dd></div>
        <div><dt>Division</dt><dd>{tierName(s.tier)}</dd></div>
        <div><dt>Upsets for you</dt><dd className="fb-num">{forU}</dd></div>
        <div><dt>Upsets against</dt><dd className="fb-num">{agU}</dd></div>
      </dl>
      {s.cups.length > 0 && <ul className="wr-cups">{s.cups.map((c) => <li key={c}>{c}</li>)}</ul>}
    </>,
    <>
      <b className="wr-mega wr-axis wr-slam">{s.best.axis}</b>
      <p className="wr-lead">{habitFor(s.best.axis).label} carried the season: an average of <b className="fb-num">{s.best.avg || '–'}</b>, the highest of the six.</p>
      <ul className="wr-bars" aria-label="Season average per axis">
        {AXES.map((a, k) => (
          <li key={a} className={a === s.best.axis ? 'best' : undefined} style={{ '--w': `${Math.min(100, (s.avgs[a] / 20) * 100)}%`, '--d': `${k * 70}ms` } as React.CSSProperties}>
            <span>{a}{a === s.best.axis && <em> best</em>}</span><i aria-hidden="true"><b /></i><span className="fb-num">{s.avgs[a] || '–'}</span>
          </li>
        ))}
      </ul>
    </>,
    <>
      {s.moments.length
        ? <ul className="wr-tix">{s.moments.map((m, k) => <li key={m} style={{ '--d': `${k * 110}ms` } as React.CSSProperties}>{m}</li>)}</ul>
        : <p className="wr-lead">A quiet season for moments.</p>}
      <figure className="wr-verdict">
        <Gremlin />
        <figcaption><span>The gremlin’s verdict</span><q>{s.verdict}</q></figcaption>
      </figure>
      <p className="wr-next"><span>What’s next</span>{s.next}</p>
    </>,
  ];
  const out = outcomeOf(s);
  const scene: SeasonScene | undefined = cur.kind === 'cover' ? { kind: 'cover', book: wantsBook(s) }
    : cur.kind === 'end' ? { kind: 'end', outcome: out } : cur.kind === 'axis' ? { kind: 'axis', axis: cur.axis } : cur.kind === 'quiet' ? { kind: 'quiet' } : undefined;
  const art = scene && seasonArt(scene);
  const tone = cur.kind === 'card' ? `wr-${cur.card + 1}` : `wr-art wr-k-${cur.kind}`;
  const title = cur.kind === 'card' ? WRAPPED_CARDS[cur.card] : cur.kind === 'cover' ? `Season ${s.season}` : cur.kind === 'end' ? 'How it ended' : cur.kind === 'axis' ? `Your ${cur.axis}` : 'The quiet night';
  const next = () => setI((k) => Math.min(n - 1, k + 1));
  const body = cur.kind === 'card' ? cards[cur.card]
    : cur.kind === 'cover' ? (
      <>
        <b className="wr-mega wr-cv">{tierName(s.tier)}</b>
        <p className="wr-lead">{wantsBook(s) ? 'The season book.' : 'The season programme.'} {s.record.W}–{s.record.D}–{s.record.L}, {finish.toLowerCase()}.</p>
      </>
    ) : cur.kind === 'end' ? (
      <>
        <div className="wr-wdl">
          {(['W', 'D', 'L'] as const).map((k) => <span key={k} style={{ '--c': WDL[k] } as CSSProperties}><b className="fb-num wr-slam">{s.record[k]}</b><small>{k === 'W' ? 'won' : k === 'D' ? 'drawn' : 'lost'}</small></span>)}
        </div>
        <div className="wr-bar" aria-hidden="true">
          {(['W', 'D', 'L'] as const).map((k) => <i key={k} style={{ flexGrow: s.record[k], '--c': WDL[k] } as CSSProperties} />)}
        </div>
        <p className="wr-out" style={{ '--oc': OUT[out].ink } as CSSProperties}>
          <svg className="wr-og" viewBox="0 0 24 24" aria-hidden="true"><path d={out === 'promoted' ? 'M12 20V5M5 12l7-7 7 7' : out === 'relegated' ? 'M12 4v15M5 12l7 7 7-7' : 'M5 12h14'} /></svg>
          <b>{s.pos ? OUT[out].word : 'Still playing'}</b><span>{s.pos ? `${ORD(s.pos)} in ${tierName(s.tier)}` : tierName(s.tier)}</span>
        </p>
      </>
    ) : cur.kind === 'axis' ? (
      <>
        <b className="wr-axname">{cur.axis}</b>
        <ul className="wr-axb" aria-label="Season average per axis">
          {AXES.map((a, k) => (
            <li key={a} className={a === cur.axis ? 'best' : undefined} style={{ '--w': `${Math.min(100, (s.avgs[a] / 20) * 100)}%`, '--i': k, '--ink': AXIS_INK[a] } as CSSProperties}>
              <span>{a}</span><i aria-hidden="true"><b /></i><em className="fb-num">{s.avgs[a] || '–'}</em>
            </li>
          ))}
        </ul>
      </>
    ) : (
      <>
        <b className="wr-mega wr-qn">Lights out</b>
        <p className="wr-lead">That is the season. Rest up; the next one starts when you do.</p>
      </>
    );
  return (
    <main className={`wr-page ${tone}`} data-o={cur.kind === 'end' ? out : undefined} style={cur.kind === 'axis' ? { '--ink': AXIS_INK[cur.axis] } as CSSProperties : undefined} aria-labelledby="wr-t">
      {art && <MomentBackdrop key={i} art={{ id: art, backdrop: false }} />}
      <ol className="wr-prog" aria-label={`Slide ${i + 1} of ${n}`}>
        {deck.map((d, k) => <li key={k} className={k < i ? 'done' : k === i ? 'on' : undefined} aria-current={k === i ? 'step' : undefined}><span className="sr">{d.kind === 'card' ? WRAPPED_CARDS[d.card] : d.kind}</span></li>)}
      </ol>
      <div className="wr-top">
        <span className="wr-kick">Season {s.season} · Wrapped</span>
        {onDone && <button type="button" className="wr-x" aria-label="Close Wrapped" onClick={onDone}>×</button>}
      </div>
      <section key={i} className="wr-slide" aria-live="polite" data-slide={cur.kind} data-tap={i < n - 1 ? 'next' : undefined} onClick={i < n - 1 ? next : undefined}>
        <h2 id="wr-t" className="wr-title">{title}</h2>
        {body}
      </section>
      <div className="wr-btns">
        {i > 0 && <button type="button" className="wr-back" onClick={() => setI(i - 1)}>Back</button>}
        {i < n - 1
          ? <button type="button" className="wr-go" onClick={next}>Next</button>
          : <button type="button" className="wr-go" onClick={onDone}>Done</button>}
      </div>
    </main>
  );
}

export function WrappedView(props: { s: SeasonSummary; onDone?: () => void }) {
  return <MomentLayer role="dialog" aria-modal="true" aria-labelledby="wr-t"><Wrapped {...props} /></MomentLayer>;
}
