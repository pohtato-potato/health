import { describe, expect, it } from 'vitest';
import { ART } from '../../src/art/manifest';
import { CUPS } from '../../src/football/cup/ladder';
import { awayWeather, isLateWinner, liveArt, momentArt, seasonArt, trophyArt, TROPHY_ART_IDS, watchWay } from '../../src/football/art/matchArt';
import type { ChanceEvent } from '../../src/football/types';

const base = { moment: 'goal' as const, home: true, moved: true, done: [] as string[], oppId: 'xyz', matchId: 'm1' };
const ch = (minute: number, side: 'atk' | 'def', ok: boolean) => ({ minute, side, ok, type: 'Cross' }) as unknown as ChanceEvent;

describe('match art', () => {
  it('not moved, home: nothing', () => expect(momentArt({ ...base, moved: false })).toBeUndefined());
  it('stage 3 home goal uses the stage painting as backdrop', () =>
    expect(momentArt({ ...base, done: ['river-end', 'crane-stand'] })).toEqual({ id: 'fb-home-s3-r4', backdrop: true }));
  it('roof built uses the home moment painting', () =>
    expect(momentArt({ ...base, done: ['river-end', 'crane-stand', 'dock-end', 'floodlights', 'roof'] })).toEqual({ id: 'fb-m-home-goal', backdrop: false }));
  it('away weather is stable and mixed', () => {
    expect(awayWeather('abc')).toBe(awayWeather('abc'));
    const w = new Set(Array.from({ length: 60 }, (_, i) => awayWeather(`m${i}`)));
    expect(w).toEqual(new Set(['wet', 'dry']));
  });
  it('real-ground extras', () => {
    const away = { ...base, home: false };
    expect(momentArt({ ...away, oppId: 'new' })?.id).toBe('fb-m-away-newcastle-goal');
    expect(momentArt({ ...away, oppId: 'bvb', moment: 'ft-loss' })?.id).toBe('fb-m-away-dortmund-loss');
    expect(momentArt({ ...away, oppId: 'bvb', moment: 'ft-win' })?.id).toMatch(/^fb-m-away-(wet|dry)-ft-win$/);
  });
  it('a screamer away is the away goal painting', () => {
    const id = momentArt({ ...base, home: false, moment: 'screamer' })?.id;
    expect(id).toBe(`fb-m-away-${awayWeather('m1')}-goal`);
    expect(momentArt({ ...base, home: false, moment: 'pens-won' })?.id).toBe(`fb-m-away-${awayWeather('m1')}-ft-win`);
  });
  it('every returned id exists', () => {
    expect(liveArt('swoop') && liveArt('their') && liveArt('pitch') && liveArt('freeze') && liveArt('studio')).toBeTruthy();
    for (const id of Object.values(TROPHY_ART_IDS)) { expect(ART).toHaveProperty(`fb-tro-${id}`); expect(ART).toHaveProperty(`fb-lift-${id}`); }
  });
  it('watchWay covers each type', () => {
    expect(watchWay('atk', 'Long shot')).toBe('pitch');
    expect(watchWay('atk', 'Long-range effort')).toBe('pitch');
    expect(watchWay('atk', 'Cross')).toBe('swoop');
    expect(watchWay('def', 'Long shot')).toBe('their');
  });
  it('every cup ladder name maps to a painted trophy', () => {
    for (const c of CUPS) { expect(trophyArt(c.name, 'plinth'), c.name).toBeDefined(); expect(trophyArt(c.name, 'lift'), c.name).toBeDefined(); }
    expect(trophyArt('The Big Cup', 'plinth')).toBe('fb-tro-bigcup');
    expect(trophyArt('The League Cup', 'plinth')).toBeUndefined();
  });
  it('late winner', () => {
    expect(isLateWinner([ch(30, 'atk', true), ch(90, 'atk', true)], { us: 2, them: 0 })).toBe(false);
    expect(isLateWinner([ch(30, 'atk', true), ch(88, 'atk', true), ch(89, 'def', false)], { us: 2, them: 1 })).toBe(false);
    expect(isLateWinner([ch(30, 'def', false), ch(90, 'atk', true)], { us: 1, them: 1 })).toBe(false);
    expect(isLateWinner([ch(30, 'def', false), ch(30, 'atk', true), ch(90, 'atk', true)], { us: 2, them: 1 })).toBe(true);
    expect(isLateWinner([ch(30, 'def', false), ch(88, 'atk', true), ch(90, 'atk', true)], { us: 2, them: 1 })).toBe(true);
  });
  it('late winner: the goal that put us ahead for good, from level or behind, at 88 or later', () => {
    expect(isLateWinner([ch(88, 'atk', true), ch(90, 'atk', true)], { us: 2, them: 0 })).toBe(true);
    expect(isLateWinner([ch(30, 'atk', true), ch(88, 'def', false), ch(89, 'atk', true)], { us: 2, them: 1 })).toBe(true);
    expect(isLateWinner([ch(30, 'atk', true), ch(60, 'def', false), ch(70, 'atk', true), ch(89, 'atk', true)], { us: 3, them: 1 })).toBe(false);
  });
  it('tier cups and prototype keys have no trophy', () => {
    for (const n of ['League Cup', 'Lower Divisions Trophy', 'Underdog Shield', 'toString', '__proto__', 'constructor']) {
      expect(trophyArt(n, 'plinth'), n).toBeUndefined();
      expect(trophyArt(n, 'lift'), n).toBeUndefined();
    }
  });
  it('seasonArt picks the cover, the scene, the axis and the quiet night', () => {
    expect(seasonArt({ kind: 'cover', book: true })).toBe('fb-season-cover-book');
    expect(seasonArt({ kind: 'cover', book: false })).toBe('fb-season-cover-programme');
    for (const o of ['promoted', 'stayed', 'relegated'] as const) expect(seasonArt({ kind: 'end', outcome: o })).toBe(`fb-season-${o}`);
    for (const a of ['Fuel', 'Pace', 'Power', 'Rest', 'Routine', 'Shape']) expect(seasonArt({ kind: 'axis', axis: a })).toBe(`fb-season-axis-${a.toLowerCase()}`);
    expect(seasonArt({ kind: 'quiet' })).toBe('fb-season-quiet-night');
    expect(seasonArt({ kind: 'axis', axis: 'Nothing' })).toBeUndefined();
  });
});
