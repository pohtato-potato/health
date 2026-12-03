import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayLayout } from '../src/screens/today/TodayLayout';
import { GOLD_GRADE, sceneGrade } from '../src/screens/today/sceneGrade';
import { MomentLayers, momentWord } from '../src/screens/today/RingMomentFx';
import { PERFECT_MS, RING_MS, type PlayingMoment } from '../src/screens/today/useRingMoment';
import { LogBuckets, type Buckets } from '../src/screens/today/LogBelow';
import { WORKOUT_INK, WORKOUT_ON_INK } from '../src/ui/inks';

const sat = (g: string) => Number(/saturate\(([\d.]+)\)/.exec(g)![1]);
const bright = (g: string) => Number(/brightness\(([\d.]+)\)/.exec(g)![1]);

describe('the painting grade: held back while rings are open, colour as they close', () => {
  it('has a grade for 0 to 4 closed rings, each richer than the one before', () => {
    const grades = [0, 1, 2, 3, 4].map(sceneGrade);
    expect(new Set(grades).size).toBe(5);
    for (let i = 1; i < grades.length; i++) {
      expect(sat(grades[i])).toBeGreaterThan(sat(grades[i - 1]));
      expect(bright(grades[i])).toBeGreaterThanOrEqual(bright(grades[i - 1]));
    }
    expect(sat(grades[0])).toBeLessThan(0.6);
    expect(sat(grades[4])).toBeGreaterThanOrEqual(1);
  });
  it('clamps out-of-range counts', () => {
    expect(sceneGrade(-1)).toBe(sceneGrade(0));
    expect(sceneGrade(9)).toBe(sceneGrade(4));
  });
  it('a perfect day goes warmer than the four-closed grade, in the moment only', () => {
    expect(GOLD_GRADE).toContain('sepia');
    expect(sceneGrade(4)).not.toContain('sepia');
  });
  it('reaches the painting through the scene, for each count of closed rings', () => {
    for (const n of [0, 1, 2, 3, 4]) {
      const html = renderToStaticMarkup(<TodayLayout scene={{ painting: 'walk-plains-day', grade: sceneGrade(n), closed: n }} line={null} rings={null} moment={null} next={null} log={null} handle={null} />);
      expect(html).toContain(`--scene-grade:${sceneGrade(n)}`);
      expect(html).toContain(`data-closed="${n}"`);
    }
  });
  it('a ring moment gives the painting its step (from, to) and a perfect day its gold', () => {
    const html = renderToStaticMarkup(<TodayLayout scene={{ painting: 'walk-plains-day', grade: sceneGrade(2), closed: 2, moment: { kind: 'ring', id: 1, from: sceneGrade(1) } }} line={null} rings={null} moment={null} next={null} log={null} handle={null} />);
    expect(html).toContain('stepping');
    expect(html).toContain(`--grade-from:${sceneGrade(1)}`);
    const gold = renderToStaticMarkup(<TodayLayout scene={{ painting: 'walk-plains-day', grade: sceneGrade(4), closed: 4, moment: { kind: 'perfect', id: 2, from: sceneGrade(3), gold: GOLD_GRADE } }} line={null} rings={null} moment={null} next={null} log={null} handle={null} />);
    expect(gold).toContain('golden');
    expect(gold).toContain(`--grade-gold:${GOLD_GRADE}`);
  });
});

describe('the ring moments', () => {
  const ring: PlayingMoment = { kind: 'ring', ring: 'protein', id: 1 };
  const perfect: PlayingMoment = { kind: 'perfect', id: 2 };
  const at = { x: 180, y: 240 };

  it('say one line: "Protein closed", "A perfect day"', () => {
    expect(momentWord(ring)).toBe('Protein closed');
    expect(momentWord(perfect)).toBe('A perfect day');
  });
  it('take about 2 s for a ring and about 3 s for a perfect day', () => {
    expect(RING_MS).toBeGreaterThanOrEqual(2000);
    expect(RING_MS).toBeLessThanOrEqual(2600);
    expect(PERFECT_MS).toBeGreaterThanOrEqual(3000);
    expect(PERFECT_MS).toBeLessThanOrEqual(3800);
  });
  it('move: a flood in the ring’s ink, a ripple, sparks and the line', () => {
    const html = renderToStaticMarkup(<MomentLayers playing={ring} at={at} />);
    expect(html).toContain('class="rm-flood"');
    expect(html).toContain('rm-ripple');
    expect((html.match(/rm-spark/g) ?? []).length).toBeGreaterThan(8);
    expect(html).toContain('--rm-ink:var(--protein)');
    expect(html).toContain('Protein closed');
    expect(html).not.toContain('rm-goldwash');
  });
  it('a perfect day adds the gold wash and gold light, and says its line', () => {
    const html = renderToStaticMarkup(<MomentLayers playing={perfect} at={at} />);
    expect(html).toContain('rm-goldwash');
    expect(html).toContain('rm-goldlight');
    expect(html).toContain('A perfect day');
  });
});

describe('figures are Big Shoulders', () => {
  // The cause of Fraunces figures: older page rules set a family on a bare `b` (e.g. `.td-num b`) and outrank the single-class
  // `.fig` token rule. Any later `.fig` rule that sets another family, or an unguarded figure rule, fails here.
  const tokens = readFileSync('src/styles/tokens.css', 'utf8');
  const art = readFileSync('src/styles/today-art.css', 'utf8');
  it('the token rule sets --figure', () => {
    expect(tokens).toMatch(/\.fig \{[^}]*font-family: var\(--figure\)/);
  });
  it('no .fig rule after tokens.css sets a different family', () => {
    for (const f of ['today.css', 'today-art.css', 'scene.css', 'football.css']) {
      const css = readFileSync(`src/styles/${f}`, 'utf8');
      for (const m of css.matchAll(/([^{}]*\.fig[^{}]*)\{([^}]*)\}/g)) {
        const fam = /font-family:\s*([^;]+)|font:[^;]*?(var\([^)]*\)|'[^']+'|"[^"]+")\s*(;|$)/.exec(m[2]);
        if (fam) expect((fam[1] ?? fam[2]).trim(), `${f}: ${m[1].trim()}`).toContain('var(--figure)');
      }
    }
  });
  it('the last rule in today-art.css outranks any bare-b rule on the page', () => {
    const last = art.slice(art.lastIndexOf('.page.td-page .fig'));
    expect(last).toContain('font-family: var(--figure)');
    expect(last).toContain('.page.td-page b.fig');
  });
});

describe('Up next', () => {
  const noop = () => {};
  const on = { food: noop, morning: noop, checklist: noop, steps: noop, session: noop, more: noop };
  const base: Omit<Buckets, 'session'> = { food: { kcal: 0, aim: 2000 }, morning: {}, checklist: { done: 0, of: 0 }, steps: { of: 10000 } };
  const slab = (id: string | undefined, done = false) => renderToStaticMarkup(<LogBuckets b={{ ...base, session: { name: 'Next one', done, id } }} on={on} />);

  it('is a slab in the next workout’s colour, with its text colour, and a Start button', () => {
    for (const [id, key] of [['A', 'A'], ['H1', 'A'], ['B', 'B'], ['H2', 'B'], ['G1', 'G1'], ['G2', 'G2']] as const) {
      const html = slab(id);
      expect(html).toContain(`background:${WORKOUT_INK[key]};color:${WORKOUT_ON_INK[key]}`);
      expect(html).toContain(`data-workout="${key}"`);
      expect(html).toContain('>Start</button>');
      expect(html).toContain('Up next');
    }
  });
  it('is plain, not another colour, for a session with no workout colour', () => {
    const html = slab('HL');
    expect(html).toContain('td-upnext');
    expect(html).not.toMatch(/class="td-upnext"[^>]*style=/);
  });
  it('says Done today with See it once trained', () => {
    const html = slab('G1', true);
    expect(html).toContain('Done today');
    expect(html).toContain('>See it</button>');
  });
  it('sits after the four tiles and before the More line', () => {
    const html = slab('A');
    expect(html.indexOf('td-bk k-morning')).toBeLessThan(html.indexOf('td-upnext"'));
    expect(html.indexOf('td-upnext"')).toBeLessThan(html.indexOf('class="td-more"'));
  });
});
