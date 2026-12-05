// Every page the Football router draws must also be a route the app hands to Football, or it opens as a 404
// (the Scouts and sponsor-talk screens did, 5 Dec, part 2a browser check).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync('src/App.tsx', 'utf8');
const football = readFileSync('src/screens/football/Football.tsx', 'utf8');
const paths = (src: string, re: RegExp) => new Set([...src.matchAll(re)].map((m) => m[1]));

describe('football routes are wired into the app', () => {
  it('every path Football draws is an app route', () => {
    const drawn = new Set([
      ...paths(football, /'(\/football\/[a-z/-]+)': \(\) =>/g),
      ...paths(football, /path === '(\/football\/[a-z/-]+)'/g),
    ]);
    const routed = paths(app, /'(\/football[a-z/-]*)': \{ el:/g);
    expect(drawn.size).toBeGreaterThan(10);
    for (const p of drawn) expect(routed.has(p), p).toBe(true);
  });
});
