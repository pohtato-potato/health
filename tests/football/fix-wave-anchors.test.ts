import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.tsx') ? [p] : [];
});

describe('in-app anchors', () => {
  it('every anchor to an in-app page in src/screens goes through the router, so the next page starts at the top', () => {
    const bad: string[] = [];
    for (const file of walk('src/screens')) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/<a\b([^>]*?)>/gs)) {
        const tag = m[1];
        if (!/\bhref=/.test(tag) || /href=\{?["'`]https?:/.test(tag) || /href=\{(?:s\.url|url)\}/.test(tag)) continue;
        if (!/onClick=/.test(tag)) bad.push(`${file}: <a${tag.slice(0, 60)}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
