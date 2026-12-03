import { describe, expect, it } from 'vitest';
import { sceneAt, type StagePhase, type Way } from '../src/screens/football/match/Swoop';

const WAYS: Way[] = ['swoop', 'pitch', 'their'];
const PHASES: StagePhase[] = ['enter', 'shot', 'shot2', 'retry', 'result'];
const nums = (v: unknown): number[] => (typeof v === 'number' ? [v] : Array.isArray(v) ? v.flatMap(nums) : v && typeof v === 'object' ? Object.values(v).flatMap(nums) : []);

describe('the painted chance with a bad clock', () => {
  for (const way of WAYS) for (const phase of PHASES) for (const e of [-50, -5000, NaN, 0, 99999]) for (const goal of [true, false]) {
    it(`${way}/${phase} at ${e}ms (goal ${goal}) stays finite`, () => {
      const s = sceneAt(way, phase, e, { land: [0.1, 0.2], ok: true }, goal);
      const all = nums({ figs: s.figs, ball: s.ball, line: s.line, cam: s.cam, shape: s.shape });
      expect(all.length).toBeGreaterThan(0);
      expect(all.every(Number.isFinite)).toBe(true);
    });
  }
});
