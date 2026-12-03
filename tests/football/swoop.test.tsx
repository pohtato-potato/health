import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { liveArt } from '../../src/football/art/matchArt';
import { readFileSync } from 'node:fs';
import { ChanceStage, ENTER_MS, FINISH_GRADE, FOCUS, PAINTED_MS, SHOT_MS, sceneAt, stageFor, verdictWord } from '../../src/screens/football/match/Swoop';
import { Pitch } from '../../src/screens/football/match/Pitch';
import { paintingUrl } from '../../src/ui/Painting';
import type { ChanceEvent } from '../../src/football/types';

const vals = { Pace: 0.6, Power: 0.6, Fuel: 0.6, Rest: 0.6, Routine: 0.6, Shape: 0.6 };
const chance = (side: 'atk' | 'def', type: string, ok = true) => ({ minute: 31, side, type, mods: [], values: vals, reach: 0.5, pct: 30, land: [0.1, 0.1], ok, glDist: null }) as unknown as ChanceEvent;
const shot = { land: [0.1, -0.1] as [number, number], ok: true };
const pitchFallback = (c: ChanceEvent) => <Pitch s={{ chance: c, flying: false, zoom: false, save: false, resultKey: 0 }} />;
const render = (c: ChanceEvent, has: Parameters<typeof stageFor>[1], phase: 'enter' | 'shot' | 'result' = 'shot') =>
  html(<ChanceStage c={c} stage={stageFor(c, has)} phase={phase} shot={shot} k={0} fallback={pitchFallback(c)} />);

describe('watching a chance, painted', () => {
  it('an attacking tap-in swoops into the goalmouth painting', () => {
    const c = chance('atk', 'Tap-in');
    const out = render(c, liveArt);
    expect(out).toContain('data-way="swoop"');
    expect(out).toContain(paintingUrl(liveArt('swoop')!)!);
    expect(out).not.toContain('fb-pitch');
  });

  it('a long shot plays on the pitch plate with painted cut-outs', () => {
    const out = render(chance('atk', 'Long shot'), liveArt);
    expect(out).toContain('data-way="pitch"');
    expect(out).toContain(paintingUrl(liveArt('pitch')!)!);
    expect(out).not.toContain(paintingUrl(liveArt('swoop')!)!);
    expect(out).toContain(paintingUrl('fb-live-player-us-run')!);
    expect(out).not.toContain('fb-pitch');
  });

  it('their chance is seen from behind your net', () => {
    const out = render(chance('def', 'Cross into the box'), liveArt);
    expect(out).toContain('data-way="their"');
    expect(out).toContain(paintingUrl(liveArt('their')!)!);
    expect(out).toContain(paintingUrl('fb-live-player-them-run')!);
  });

  it('no paintings: today\'s pitch renders', () => {
    for (const c of [chance('atk', 'Tap-in'), chance('atk', 'Long shot'), chance('def', 'Corner')]) {
      expect(stageFor(c, () => undefined)).toBeUndefined();
      const out = render(c, () => undefined);
      expect(out).toContain('fb-pitch');
      expect(out).not.toContain('class="swoop ');
    }
  });

  it('a kept ball is never staged', () => expect(stageFor({ ...chance('atk', 'Tap-in'), kept: true }, liveArt)).toBeUndefined());

  it('the swoop works without the pitch plate; both plates stack when present', () => {
    const only = (k: string) => (k === 'swoop' ? 'fb-live-swoop-goalmouth' : undefined);
    expect(stageFor(chance('atk', 'Cross into the box'), only)?.plates).toEqual(['fb-live-swoop-goalmouth']);
    expect(stageFor(chance('atk', 'Cross into the box'), liveArt)?.plates).toEqual(['fb-live-pitch-plate', 'fb-live-swoop-goalmouth']);
  });

  it('the shape opens on a goal for either side, judged on the shot that was taken', () => {
    const open = (way: 'swoop' | 'their', ok: boolean, goal: boolean) => sceneAt(way, 'shot', way === 'their' ? 2400 : 2900, { land: [0.5, 0.5], ok } as never, goal).shape?.open;
    // Our attack: in shape (ok) scores. Their chance: out of shape (!ok) scores.
    expect(open('swoop', true, true)).toBeLessThan(1);
    expect(open('swoop', false, false)).toBe(1);
    expect(open('their', false, true)).toBeLessThan(1);
    expect(open('their', true, false)).toBe(1);
  });

  it('each chance takes about 8 s', () => {
    const total = PAINTED_MS.enter + SHOT_MS + PAINTED_MS.result;
    expect(PAINTED_MS.enter).toBe(ENTER_MS);
    expect(total).toBeGreaterThanOrEqual(7500);
    expect(total).toBeLessThanOrEqual(8500);
  });

  it('the swoop cuts from the pitch to the goalmouth, the ball lands on the stored landing', () => {
    expect(sceneAt('swoop', 'enter', 1000, shot, true).plate).toBe(0);
    expect(sceneAt('swoop', 'enter', 2500, shot, true).plate).toBe(1);
    expect(sceneAt('swoop', 'enter', 2500, shot, true).blur).toBe(true);
    const end = sceneAt('swoop', 'result', 0, shot, false);
    expect(end.landed).toBe(true);
    // The measured goal frame (part 6): cx 45, cy 70.5, rx 24, ry 10.5.
    expect(end.ball!.x).toBeCloseTo(45 + 0.1 * 24, 5);
    expect(end.ball!.y).toBeCloseTo(70.5 - 0.1 * 10.5, 5);
  });

  it('the verdict word keeps ours orange and theirs rose', () => {
    expect(verdictWord(chance('atk', 'Tap-in', true))).toEqual(['GOAL', 'orange']);
    expect(verdictWord(chance('def', 'Tap-in', false))).toEqual(['THEIR GOAL', 'rose']);
    expect(verdictWord(chance('def', 'Tap-in', true))[1]).toBe('mint');
  });

  it('match figures are faceless: no face drawn, only the cut-out sprites', () => {
    expect(render(chance('atk', 'Long shot'), liveArt)).not.toMatch(/face|eye|<circle[^>]*class="[^"]*head/);
  });

  it('every way plays board 11\u2019s slow-mo flight inside the shot, then the finish grade', () => {
    // swoop 2000 ms from 750, pitch 2200 ms from 600, their 1800 ms from 400 (the ball is still flying one frame before).
    expect(sceneAt('swoop', 'shot', 2700, shot, false).landed).toBe(false);
    expect(sceneAt('swoop', 'shot', 2760, shot, false).landed).toBe(true);
    expect(sceneAt('pitch', 'shot', 2700, shot, false).landed).toBe(false);
    expect(sceneAt('pitch', 'shot', 2800, shot, false).landed).toBe(true);
    expect(sceneAt('their', 'shot', 2100, shot, false).landed).toBe(false);
    expect(sceneAt('their', 'shot', 2200, shot, false).landed).toBe(true);
    for (const w of ['swoop', 'pitch', 'their'] as const) {
      expect(750 + 2000).toBeLessThan(SHOT_MS);
      expect(sceneAt(w, 'shot', SHOT_MS, shot, false).filter).not.toBe(FINISH_GRADE);
      expect(sceneAt(w, 'result', 0, shot, false).filter).toBe(FINISH_GRADE);
    }
  });

  it('the plate covers the stadium, cropped about the way\u2019s focal row', () => {
    const css = readFileSync('src/styles/swoop.css', 'utf8');
    expect(css).toMatch(/\.swoop \{[^}]*container-type: size/);
    const plate = /\.sw-plate \{[^}]*\}/.exec(css)![0];
    expect(plate).toContain('max(100cqw, 56.25cqh)');
    expect(plate).toMatch(/--ph: calc\(var\(--pw\) \* 16 \/ 9\)/);
    expect(plate).not.toMatch(/height: 100%|aspect-ratio/);
    expect(css).toMatch(/\.sw-img \{[^}]*object-fit: cover; object-position: 50% calc\(var\(--fy/);
    for (const way of ['swoop', 'pitch', 'their'] as const) {
      const out = render(chance(way === 'their' ? 'def' : 'atk', way === 'pitch' ? 'Long shot' : 'Cross into the box'), liveArt);
      expect(out).toContain(`--fy:${FOCUS[way]}`);
      expect(out).toContain(`transform-origin:50% ${FOCUS[way] * 100}%`);
      // The overlay shares the plate's 9:16 space, so the sprites sit on the painted pitch.
      expect(out).toContain('viewBox="0 0 90 160"');
    }
  });
});
