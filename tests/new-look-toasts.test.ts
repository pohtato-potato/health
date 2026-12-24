import { describe, expect, it } from 'vitest';
import { upNext } from '../src/ui/Toasts';

describe('one pop-up at a time', () => {
  it('shows the oldest waiting one, and lets an Undo jump the queue', () => {
    type T = { id: number; action?: { label: string } };
    const a: T = { id: 1 }, b: T = { id: 2 }, undo: T = { id: 3, action: { label: 'Undo' } };
    expect(upNext([a, b])).toBe(a);
    expect(upNext([a, b, undo])).toBe(undo);
    expect(upNext([])).toBeUndefined();
  });
});
