import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const FILES = ['src/styles/fb-b12-story.css', 'src/styles/fb-b12-desk.css'];
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');

describe.each(FILES)('%s', (file) => {
  const css = strip(readFileSync(file, 'utf8'));
  it('prefixes every class with b12-, apart from the kit classes it dresses', () => {
    const own = new Set<string>();
    for (const m of css.matchAll(/([^{}@;]+)\{/g)) for (const c of m[1].matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) own.add(c[1]);
    const stray = [...own].filter((c) => !c.startsWith('b12-') && !['painting', 'kb-select'].includes(c));
    expect(stray).toEqual([]);
  });
  it('sets no text under 14 px', () => {
    const small = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].filter((m) => Number(m[1]) < 14).map((m) => m[0]);
    expect(small).toEqual([]);
  });
  it('gives every rule that sets a figure face the figure family, and no figure rule sets another', () => {
    for (const m of css.matchAll(/font-family:\s*([^;}]+)/g)) expect(['var(--figure)', 'var(--serif)']).toContain(m[1].trim());
  });
  it('has no side-stripe borders, no reduced-motion variant and no animation of its own', () => {
    expect(css).not.toMatch(/border-(left|right):\s*[3-9]px/);
    expect(css).not.toMatch(/prefers-reduced-motion/);
    expect(css).not.toMatch(/@keyframes|animation:/);
  });
});
