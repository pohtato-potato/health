import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAllDays } from '../../db/hooks';
import { back, go, useRoute } from '../../router';
import { Icon } from '../../ui/Icon';
import { Painting } from '../../ui/Painting';
import { fmtInt } from '../../domain/format';
import { CHAPTERS, kmFromSteps } from '../../domain/walk';
import { CHAPTER_SLIDE_MS, chapterFilm, type ChapterFilm } from '../../walk/chapterFilm';
import { auroraFor } from '../../walk/page';
import { stepsByDay } from '../../walk/runs';
import { TrailDrawing } from '../../walk/ui/TrailDrawing';
import { Bar, Empty } from './map/Bits';
import { WalkFrame } from './WalkFrame';

/** A finished chapter's film at #/chapter?n=: about fifteen seconds of frames that move on by themselves; a tap moves on, Skip leaves. */
export function ChapterFilmPage() {
  const n = Number(useRoute().params.get('n'));
  const days = useAllDays();
  const [i, setI] = useState(0);
  const [run, setRun] = useState(0);
  const film = days ? chapterFilm(n, stepsByDay(days)) : undefined;
  const frames = film ? film.slides.length + 1 : 0;
  const last = i >= frames - 1;
  useEffect(() => {
    if (!film || last) return;
    const t = window.setTimeout(() => setI((k) => k + 1), CHAPTER_SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [film?.n, i, last]);
  const leave = () => back('/road');
  if (!days) return <div className="page bare" />;
  if (!film) {
    const km = kmFromSteps([...stepsByDay(days).values()].reduce((x, y) => x + y, 0));
    const c = CHAPTERS.find((x) => x.n === n) ?? CHAPTERS[0];
    const done = Math.max(0, Math.min(1, (km - c.start) / (c.end - c.start)));
    return (
      <WalkFrame as="main" tint={auroraFor('plains')}>
        <Empty title="This chapter isn’t walked yet" line={`${c.name}: its film plays when you reach the end.`} kind="fort" action="The road so far" onAction={() => go('/road', {}, { replace: true })}>
          <Bar done={done} />
          <p>{fmtInt(Math.max(1, c.end - km))} km to go.</p>
        </Empty>
      </WalkFrame>
    );
  }
  return <ChapterFilmView key={run} film={film} i={i} frames={frames} onTap={() => (last ? undefined : setI(i + 1))} onLeave={leave} onAgain={() => {
        const a = replayState(run);
        setI(a.i);
        setRun(a.run);
      }} />;
}

/** Again starts from the first frame and remounts the view (a new run), so the Ken Burns drift replays from its start. */
export function replayState(run: number): { i: number; run: number } {
  return { i: 0, run: run + 1 };
}

const COUNT_MS = 1200;
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The text of a big number part-way through its count (k from 0 to 1, ease-out cubic), keeping its commas, decimals and unit. */
export function countText(final: string, k: number): string {
  const m = /^(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(final);
  if (!m) return final;
  const v = parseFloat(m[1].replace(/,/g, ''));
  const d = (m[1].split('.')[1] ?? '').length;
  const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
  const n = v * e;
  const num = m[1].includes(',') ? n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }) : n.toFixed(d);
  return num + m[2];
}

/** A big number that counts up on screen. It writes el.textContent over React's text child, which is safe only because .film-rise is keyed per slide, so CountUp remounts each slide. It renders its final value (and data-n), then counts from zero in an effect. */
function CountUp({ value, style }: { value: string; style: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const numeric = /^\d/.test(value);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || !numeric || typeof requestAnimationFrame === 'undefined') return;
    el.textContent = countText(value, 0);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / COUNT_MS);
      el.textContent = countText(value, k);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = value;
    };
  }, [value, numeric]);
  return (
    <>
      <div ref={ref} className="film-big tn" data-n={numeric ? value : undefined} style={style} aria-hidden="true">
        {value}
      </div>
      <span className="sr-only">{value}</span>
    </>
  );
}

/** The film itself: the open painting drifts while the slides play, the last slide crossfades to the close painting, then the map. */
export function ChapterFilmView({ film, i, frames, onTap, onLeave, onAgain }: { film: ChapterFilm; i: number; frames: number; onTap: () => void; onLeave: () => void; onAgain: () => void }) {
  const last = i >= frames - 1;
  const s = film.slides[i];
  const end = i >= film.slides.length - 1;
  return (
    <div className="film chapter-film wk-film" onClick={onTap}>
      <div className={end ? 'cam end' : 'cam'} aria-hidden="true">
        <div className="kbw k1">
          <Painting id="walk-chapter-open" className="kb" eager />
        </div>
        <div className="kbw k2">
          <Painting id="walk-chapter-close" className="kb" eager />
        </div>
      </div>
      <div className={last ? 'film-shade map' : 'film-shade'} aria-hidden="true" />
      <div className="film-bars" aria-hidden="true" style={{ ['--slide' as string]: `${CHAPTER_SLIDE_MS}ms` }}>
        {Array.from({ length: frames }, (_, k) => (
          <i key={k} className={k < i || last ? 'done' : k === i ? 'now' : undefined} />
        ))}
      </div>
      <button
        type="button"
        className="icon-btn film-close"
        aria-label="Skip the film"
        onClick={(e) => {
          e.stopPropagation();
          onLeave();
        }}
      >
        <Icon name="close" size={22} />
      </button>
      <div className="film-body" aria-live="polite">
        {last ? (
          <div className="film-rise" key="map">
            <TrailDrawing fromKm={film.fromKm} toKm={film.toKm} label={`Chapter ${film.n}, ${film.name}, on the map`} />
            <div className="t17 lh center">Chapter {film.n}, walked.</div>
          </div>
        ) : (
          <div className="film-rise" key={i}>
            <CountUp value={s.big} style={{ color: 'var(--sage)', fontSize: s.big.length > 6 ? 56 : 88 }} />
            <div className="t17 lh">{s.small}</div>
          </div>
        )}
      </div>
      {last ? (
        <div className="row film-foot" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn ghost grow"
            onClick={(e) => {
              e.stopPropagation();
              onAgain();
            }}
          >
            Again
          </button>
          <button
            type="button"
            className="btn grow"
            onClick={(e) => {
              e.stopPropagation();
              onLeave();
            }}
          >
            Done
          </button>
        </div>
      ) : (
        <div className="t14 q film-foot center">Tap to move on</div>
      )}
    </div>
  );
}
