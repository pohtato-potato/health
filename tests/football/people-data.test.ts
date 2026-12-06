// The real people snapshot (part 3a, Task 13): every world club has a manager and eleven, nobody is at two clubs.
import { describe, expect, it } from 'vitest';
import people from '../../src/football/data/people.json';
import world from '../../src/football/data/world.json';
import type { Snapshot } from '../../src/football/world/people';

const snap = people as unknown as Snapshot;

describe('the people snapshot', () => {
  it('has a date it was taken', () => {
    expect(snap.taken).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('gives every world club a manager and eleven with a keeper', () => {
    for (const c of world.clubs) {
      const club = snap.clubs[c.id];
      expect(club, c.id).toBeDefined();
      expect(club.manager.name, c.id).toBeTruthy();
      expect(club.xi.length, c.id).toBe(11);
      expect(club.xi.some((p) => p.position === 'GK'), c.id).toBe(true);
    }
  });
  it('puts nobody at two clubs, and keeps ratings on the 1–100 scale', () => {
    const seen = new Map<string, string>();
    for (const [id, club] of Object.entries(snap.clubs)) for (const p of [...club.xi, ...club.youth]) {
      expect(seen.get(p.name), `${p.name} at ${id} and ${seen.get(p.name)}`).toBeUndefined();
      seen.set(p.name, id);
      expect(p.rating).toBeGreaterThanOrEqual(1);
      expect(p.rating).toBeLessThanOrEqual(100);
    }
  });
  it('invents at most 3 per club, apart from the one club with no listed squad', () => {
    for (const [id, club] of Object.entries(snap.clubs)) {
      if (id === 'kbs') continue;
      expect(club.xi.filter((p) => p.invented).length, id).toBeLessThanOrEqual(3);
    }
  });
});

describe('the EA FC 27 ratings (owner, round 19)', () => {
  it('carries the fitted club-to-player line, and most XIs sit within the ±6 the game allows', () => {
    expect(snap.scale).toBeDefined();
    const { a, b } = snap.scale!;
    const rating = new Map(world.clubs.map((c) => [c.id, c.rating]));
    const off = Object.entries(snap.clubs).map(([id, c]) =>
      Math.abs(c.xi.reduce((s, p) => s + p.rating, 0) / c.xi.length - (a + b * rating.get(id)!)));
    expect(off.filter((d) => d > 6).length).toBeLessThanOrEqual(3);
  });
});
