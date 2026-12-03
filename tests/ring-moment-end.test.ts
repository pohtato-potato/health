import { describe, expect, it } from 'vitest';
import { layersFinished } from '../src/screens/today/RingMomentFx';
import { MOMENT_GRACE_MS } from '../src/screens/today/useRingMoment';

const root = (states: string[] | null) =>
  ({ getAnimations: states === null ? undefined : () => states.map((playState) => ({ playState })) }) as unknown as Element;

describe('a ring moment ends when its layers do, not on a clock', () => {
  it('is not done while any layer is still running', () => {
    expect(layersFinished(root(['finished', 'running']))).toBe(false);
  });
  it('is done once every layer has finished', () => {
    expect(layersFinished(root(['finished', 'finished']))).toBe(true);
  });
  it('is not done before any layer has started', () => {
    expect(layersFinished(root([]))).toBe(false);
  });
  it('without the animations API, hands over to the backstop at once', () => {
    expect(layersFinished(root(null))).toBe(true);
  });
  it('the backstop leaves room for a slow first paint', () => {
    expect(MOMENT_GRACE_MS).toBeGreaterThanOrEqual(2000);
  });
});
