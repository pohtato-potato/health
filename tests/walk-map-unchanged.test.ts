import { describe, expect, it } from 'vitest';
import { addDays } from '../src/domain/dates';
import { ALL_STOPS, crossings, kmFromSteps } from '../src/domain/walk';
import type { RouteRun } from '../src/domain/types';
import { CITY_LIST, PLACES, passedOn, walkDays } from '../src/walk/map/model';
import { routeKm, runState, stepsByDay } from '../src/walk/runs';

// The map is a new view of saved steps: it must give the same distance, the same places
// reached on the same days, and leave a chosen walk exactly where the old screens had it.
const start = '2026-09-01';
const days = Array.from({ length: 110 }, (_, i) => ({ date: addDays(start, i), steps: 6000 + ((i * 937) % 5000) })).filter((_, i) => i % 17 !== 5);
const today = addDays(start, 109);
const steps = stepsByDay(days);
const walk = walkDays(days, start, today);

describe('walk as a map changes nothing that was saved or counted', () => {
  it('gives the same distance as the saved steps added up', () => {
    expect(walk.km).toBe(kmFromSteps(days.reduce((a, d) => a + d.steps, 0)));
    expect(walk.total.at(-1)).toBe(walk.km);
  });

  it('has reached the same places on the same days', () => {
    for (const list of [PLACES, CITY_LIST, ALL_STOPS]) {
      const before = crossings(steps, [...list]);
      const after = [...list].filter((s) => s.km > 0 && passedOn(walk, s.km));
      expect(after.length).toBeGreaterThan(0);
      expect(after.map((s) => `${s.name} ${passedOn(walk, s.km)}`).sort()).toEqual(
        before
          .filter((s) => s.km > 0)
          .map((s) => `${s.name} ${s.date}`)
          .sort(),
      );
    }
  });

  it('keeps a chosen walk at the same distance and state', () => {
    const run: RouteRun = { id: 'dandi', spans: [{ from: addDays(start, 89) }] };
    const def = { km: 387 };
    const saved = JSON.stringify(run);
    const counted = kmFromSteps(days.filter((d) => d.date >= addDays(start, 89)).reduce((a, d) => a + d.steps, 0));
    expect(routeKm(run, def, steps)).toBeCloseTo(Math.min(counted, def.km), 6);
    expect(runState(run, def, routeKm(run, def, steps))).toBe('walking');
    walkDays(days, start, today);
    expect(JSON.stringify(run)).toBe(saved);
  });
});
