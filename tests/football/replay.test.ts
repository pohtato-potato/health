// Part 1, task 9: every match is watched live from what was true at 4 am; the replay player and the catch-up reel are gone.
import './helpers/windowStub';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { matchViewOf } from '../../src/screens/football/Football';

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const sources = walk('src').filter((f) => /\.tsx?$/.test(f));

describe('the match route', () => {
  it('?id= is the full-time page, ?live=1 is the live match, ?reel=1 is Tonight', () => {
    expect(matchViewOf(new URLSearchParams('id=abc'))).toBe('full-time');
    expect(matchViewOf(new URLSearchParams(''))).toBe('full-time');
    expect(matchViewOf(new URLSearchParams('live=1'))).toBe('live');
    expect(matchViewOf(new URLSearchParams('reel=1'))).toBe('tonight');
    expect(matchViewOf(new URLSearchParams('id=abc&at=5000&pause=1'))).toBe('full-time');
  });
});

describe('replays are gone', () => {
  it('no source file imports CatchUp, the replay timeline or the replay player', () => {
    for (const f of sources) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/from '[^']*\/CatchUp'/);
      expect(src, f).not.toMatch(/\btimeline\b[^;\n]*from '[^']*\/Replay'/);
      expect(src, f).not.toMatch(/MatchPlayer|storedGate|ReelRoute/);
    }
  });
});
