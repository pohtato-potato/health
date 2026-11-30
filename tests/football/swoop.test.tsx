import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { liveArt } from '../../src/football/art/matchArt';
import { ChanceStage, PAINTED_MS, sceneAt, stageFor, verdictWord } from '../../src/screens/football/match/Swoop';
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
      expect(out).not.toContain('class="sw ');
    }
  });

  it('a kept ball is never staged', () => expect(stageFor({ ...chance('atk', 'Tap-in'), kept: true }, liveArt)).toBeUndefined());

  it('the swoop works without the pitch plate; both plates stack when present', () => {
    const only = (k: string) => (k === 'swoop' ? 'fb-live-swoop-goalmouth' : undefined);
    expect(stageFor(chance('atk', 'Cross into the box'), only)?.plates).toEqual(['fb-live-swoop-goalmouth']);
    expect(stageFor(chance('atk', 'Cross into the box'), liveArt)?.plates).toEqual(['fb-live-pitch-plate', 'fb-live-swoop-goalmouth']);
  });

  it('each chance takes about 8 s', () => {
    expect(PAINTED_MS.enter + 2500 + PAINTED_MS.result).toBeGreaterThanOrEqual(7500);
    expect(PAINTED_MS.enter + 2500 + PAINTED_MS.result).toBeLessThanOrEqual(8500);
  });

  it('the swoop cuts from the pitch to the goalmouth, the ball lands on the stored landing', () => {
    expect(sceneAt('swoop', 'enter', 1000, shot, true).plate).toBe(0);
    expect(sceneAt('swoop', 'enter', 3000, shot, true).plate).toBe(1);
    expect(sceneAt('swoop', 'enter', 3000, shot, true).blur).toBe(true);
    const end = sceneAt('swoop', 'result', 0, shot, false);
    expect(end.landed).toBe(true);
    expect(end.ball!.x).toBeCloseTo(44.5 + 0.1 * 24, 5);
    expect(end.ball!.y).toBeCloseTo(73 - 0.1 * 13, 5);
  });

  it('the verdict word keeps ours orange and theirs rose', () => {
    expect(verdictWord(chance('atk', 'Tap-in', true))).toEqual(['GOAL', 'orange']);
    expect(verdictWord(chance('def', 'Tap-in', false))).toEqual(['THEIR GOAL', 'rose']);
    expect(verdictWord(chance('def', 'Tap-in', true))[1]).toBe('mint');
  });

  it('match figures are faceless: no face drawn, only the cut-out sprites', () => {
    expect(render(chance('atk', 'Long shot'), liveArt)).not.toMatch(/face|eye|<circle[^>]*class="[^"]*head/);
  });
});
