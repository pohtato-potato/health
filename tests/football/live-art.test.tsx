// Part 6 (spec 6.1 to 6.3): the play view, the call, the goal frames and the figure fonts, through the real screens.
import './helpers/legacyWorld1';
import { headOf } from '../../src/football/store/waiting';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { hexagon, polygon, radii } from '../../src/football/radar';
import { kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { nextChance, startMatch } from '../../src/football/engine';
import { pausedInput } from '../../src/football/store/paused';
import { CallView, HalfView, LivePlay } from '../../src/screens/football/match/Live';
import { GOAL_FRAME, shapeBox, type Way } from '../../src/screens/football/match/Swoop';
import { AXIS_INK } from '../../src/ui/inks';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-live-art-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});

describe('the shape stays inside the goal frame (6.1)', () => {
  const ways: Way[] = ['swoop', 'pitch', 'their'];
  it('the swoop is the measured frame', () => {
    const b = shapeBox('swoop');
    expect(b).toEqual({ x0: 21, x1: 69, top: 60, line: 81 });
  });
  it.each(ways)('%s: the shape’s full extent sits inside the plate’s goal frame, its lowest point no lower than the goal line', (w) => {
    const b = shapeBox(w), f = GOAL_FRAME[w];
    expect(b.x0).toBeGreaterThanOrEqual(f.x0);
    expect(b.x1).toBeLessThanOrEqual(f.x1);
    expect(b.top).toBeGreaterThanOrEqual(f.top);
    expect(b.line).toBeLessThanOrEqual(f.line);
  });
  it('the real hexagon and a full-strength shape never leave the box', () => {
    for (const p of [...hexagon(1), ...polygon(radii({ Pace: 20, Power: 20, Fuel: 20, Rest: 20, Routine: 20, Shape: 20 }, 'atk'))]) {
      expect(Math.abs(p[0])).toBeLessThanOrEqual(1 + 1e-9);
      expect(Math.abs(p[1])).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});

describe('the play view is the bug, the chance and the crowd (6.1)', () => {
  it('has none of the odds, the move, the chips or the % readout, and keeps Skip and Sound', async () => {
    await kickOff('2026-11-06');
    const s = (await db.fbSave.get('save'))!;
    const out = html(<LivePlay p={headOf(s)!} save={s} onEnd={() => {}} />);
    for (const x of ['Moved the odds', 'The move', 'to stop it', 'to score', 'your chance', 'their chance', 'ms-chance', 'lt-pct', 'ms-line', 'ms-tagrow', 'mb-names', 'ms-verdict']) expect(out, x).not.toContain(x);
    expect(out.replace(/<[^>]*>/g, ' ')).not.toMatch(/\d+\s*%/);
    expect(out).toContain('mx-bug');
    expect(out).toContain('lt-crowd');
    expect(out).toContain('Skip to the result');
    expect(out).toContain('class="ms-sound"');
  });
});

describe('the call (6.2)', () => {
  async function offer() {
    await kickOff('2026-11-06');
    const s = (await db.fbSave.get('save'))!;
    const st = startMatch(pausedInput(headOf(s)!, s, { watch: true, halfSeen: true }));
    while (nextChance(st)) { /* to the first call */ }
    return { s, o: st.stop!.kind === 'call' ? st.stop!.offer : undefined, st };
  }
  it('three slabs in their axis inks, each leading with a big figure, then one line', async () => {
    const { s, o, st } = await offer();
    const out = html(<CallView offer={o!} p={headOf(s)!} save={s} chances={st.chances} onPick={() => {}} />);
    const slabs = [...out.matchAll(/<button type="button" class="mx-slab" style="([^"]*)"[^>]*><b class="mx-pct fig( mx-word)?">([^<]*)<\/b><span><b>([^<]*)<\/b><small>([^<]*)<\/small><\/span><\/button>/g)];
    expect(slabs).toHaveLength(3);
    const inks = [AXIS_INK[o!.options[0].axis!], AXIS_INK.Power, AXIS_INK.Routine];
    slabs.forEach((m, i) => expect(m[1]).toContain(`--ink:${inks[i]}`));
    expect(slabs[0][3]).toBe(`${o!.options[0].pct}%`);
    expect(slabs[1][3]).toBe(`${o!.options[1].pct}%`);
    expect(slabs[2][3]).toBe('Safe');
    // The figure leads: it comes before the name inside each slab.
    for (const m of slabs) expect(m[0].indexOf('mx-pct')).toBeLessThan(m[0].indexOf(m[4]));
  });
  it('the frozen picture is framed with the question set into it, and the ring lives inside the frame', async () => {
    const { s, o, st } = await offer();
    const out = html(<CallView offer={o!} p={headOf(s)!} save={s} chances={st.chances} onPick={() => {}} />);
    expect(out).toMatch(/<figure class="mx-frame lt-frozen">.*cf-ring.*<figcaption class="mx-ask"><h2 class="mx-q">/);
    expect(out).toContain('What do you shout?');
    // Fault 5: the ring is not a viewport overlay behind the question and the first option.
    const css = readFileSync('src/styles/goal-recipe.css', 'utf8');
    expect(css).not.toMatch(/\.cf-back[^{]*\{[^}]*position: fixed/);
    expect(css).toMatch(/\.cf-back \{ position: absolute/);
  });
});

describe('half-time (fault 4)', () => {
  it('the studio painting is not under a heavy scrim, the words have their own sheet, and the score is a dark plate', async () => {
    await kickOff('2026-11-06');
    const s = (await db.fbSave.get('save'))!;
    const out = html(<HalfView p={headOf(s)!} save={s} chances={[]} score={[1, 0]} onGo={() => {}} />);
    expect(out).toContain('mx-sheet');
    expect(out).toContain('mx-bug mx-big');
    expect(out).toContain('Half-time');
    const css = readFileSync('src/styles/look-tonight.css', 'utf8');
    expect(css).not.toContain('#0b0a18e6');
  });
});

describe('figures on the match screens are Big Shoulders', () => {
  const css = readFileSync('src/styles/match-art.css', 'utf8');
  it('no .fig rule in the stylesheet sets a different family', () => {
    for (const m of css.matchAll(/([^{}]*\.fig[^{}]*)\{([^}]*)\}/g)) {
      const fam = /font-family:\s*([^;]+)/.exec(m[2]);
      if (fam) expect(fam[1].trim(), m[1].trim()).toContain('var(--figure)');
    }
  });
  it('the last rule outranks any bare-b rule on the page and on the goal', () => {
    const last = css.slice(css.lastIndexOf('.mx-page .fig'));
    expect(last).toContain('font-family: var(--figure)');
    for (const sel of ['.mx-page b.fig', '.mx-goal b.fig', '.mx-page .mx-n i']) expect(last).toContain(sel);
  });
  it('nothing in the stylesheet is set below 14 px', () => {
    for (const m of css.matchAll(/font(?:-size)?:[^;}]*?\b(\d+(?:\.\d+)?)px/g)) expect(Number(m[1]), m[0]).toBeGreaterThanOrEqual(14);
  });
  it('there is no reduced-motion or battery-saver variant', () => {
    expect(css).not.toMatch(/prefers-reduced-motion|battery/i);
  });
});
