import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { buildable, buildDays, buildNight, daysDone, type BuildState } from '../../src/football/build/build';
import { projectById } from '../../src/football/content/projects';
import type { FbBundle } from '../../src/football/store/tables';
import type { Gates } from '../../src/football/tree/projects';

const first = '2026-11-06';
const video = projectById('training-video')!;

describe('building days', () => {
  it('counts habit requirements as days with a one-day minimum', () => {
    expect(buildDays(projectById('cafe-tea')!)).toBe(8);
    expect(buildDays(video)).toBe(25);
    expect(buildDays(projectById('kaai-corners')!)).toBe(70);
    expect(buildDays(projectById('shop-1')!)).toBe(1);
  });

  it('uses the ground and stage gates and leaves journeys out', () => {
    const g: Gates = { tier: 3, moved: false, done: ['training-2'], researched: ['r-videoroom', 'p-minibus'] };
    const bundles = new Map([['shop-1', { id: 'shop-1', progress: {}, done: first }]]);
    const ids = (gates: Gates) => buildable(gates, bundles).map((p) => p.id);
    expect(ids(g)).toEqual(expect.arrayContaining(['cafe-1', 'training-video']));
    for (const id of ['shop-1', 'long-road', 'physio']) expect(ids(g)).not.toContain(id);
    expect(ids({ ...g, moved: true })).toContain('physio');
    expect(ids({ ...g, tier: 4 })).not.toContain('training-video');
    expect(ids({ ...g, researched: [] })).not.toContain('training-video');
    expect(ids({ ...g, done: [] })).not.toContain('training-video');
  });

  it.each([
    { progress: 10, strong: false, nights: 15 },
    { progress: 0, strong: true, nights: 13 },
  ])('finishes after $nights nights with $progress days carried over and strong=$strong', ({ progress, strong, nights }) => {
    const id = video.id;
    const original: FbBundle = { id, progress: { training: progress } };
    expect(daysDone(video, original)).toBe(progress);
    let s: BuildState = { queue: [id, 'shop-1'] };
    let bundles = new Map([[id, original]]);
    let budget = 1;
    for (let i = 0; i < nights; i++) {
      const date = addDays(first, i);
      const out = buildNight(s, bundles, budget, date, strong);
      const last = i === nights - 1;
      expect(out.budget).toBe(0.2);
      expect(out.state).toMatchObject({ queue: ['shop-1'] });
      expect(out.state.current).toBe(last ? undefined : id);
      expect(out.finished).toBe(last ? id : undefined);
      expect(out.bundles.get(id)).toMatchObject({ paid: first, work: (i + 1) * (strong ? 2 : 1) });
      expect(out.bundles.get(id)?.done).toBe(last ? date : undefined);
      expect(daysDone(video, out.bundles.get(id))).toBe(progress + (i + 1) * (strong ? 2 : 1));
      ({ state: s, bundles, budget } = out);
    }
    expect(original).toEqual({ id, progress: { training: progress } });
  });

  it('waits for the full price at the head even if a cheaper build is queued', () => {
    const state = { queue: [video.id, 'shop-1'] };
    const bundles = new Map([[video.id, { id: video.id, progress: { training: 25 } }]]);
    const blocked = buildNight(state, bundles, 0.5, first, true);
    expect(blocked).toMatchObject({ waiting: 0.3, budget: 0.5 });
    expect(blocked.state.queue).toEqual(state.queue);
    expect(blocked.state.current).toBeUndefined();
    expect(blocked.finished).toBeUndefined();
    expect(blocked.bundles).toEqual(bundles);
    const next = addDays(first, 1);
    const funded = buildNight(blocked.state, blocked.bundles, 1, next, false);
    expect(funded).toMatchObject({ finished: video.id, budget: 0.2, state: { queue: ['shop-1'] } });
    expect(funded.bundles.get(video.id)).toMatchObject({ paid: next, done: next, work: 1 });
    expect(funded.bundles.has('shop-1')).toBe(false);
  });
});
