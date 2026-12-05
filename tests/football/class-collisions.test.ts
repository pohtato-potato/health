// A class this branch introduces must not already mean something else. `.sw` (the app's toggle switch) and `.gr`
// (the glow rings) were each taken before the painted-match work reused them as roots; the result was a chance stage
// that rendered as a 48x28 switch. Markup tests cannot see that, so compare the CSS against the pre-branch tree.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const BASE = 'bc99141';
const DIR = 'src/styles';
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const classesIn = (css: string): Set<string> => {
  const out = new Set<string>();
  for (const m of strip(css).matchAll(/([^{}@;]+)\{/g)) for (const c of m[1].matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) out.add(c[1]);
  return out;
};

// Files wholly new on this branch: every class in them is ours, except the parents and modifiers they extend.
const NEW_FILES = ['swoop.css', 'goal-recipe.css', 'trophy-lift.css', 'cards-paint.css', 'match-art.css'];
const SHARED = new Set([
  // existing pages and parts the painted match plugs into
  'fb-field', 'fb-takeover', 'lt-ft', 'lt-page', 'lt-goal', 'lt-pre', 'ws-page', 'ms-streamers', 'cup-won', 'cup-lead', 'sc-page', 'sl-23', 'lk',
  // the card, its viewer back and the player head that cards-paint.css dresses
  'k6', 'k6in', 'r3', 'r4', 'lgD', 'pr19', 'cv-back', 'bd19-c', 'sh6',
  // the packs page button and the painting element the walkout and the button dress
  'kk-pack', 'painting',
  // part 6's match-art.css dresses these existing parts of the match screens (every class of its own is mx-)
  'fb-au', 'fb-art', 'fb-duel', 'crest-ground', 'lt-fit', 'md-opp', 'ms-sound', 'ms-skip', 'ms-callpitch', 'fig', 'k-help',
  // modifiers only ever used compounded onto one of our roots
  'dim', 'dimmed', 'them', 'us', 'gk', 'rose', 'mint', 'pearl', 'r2', 'turns', 'test', 'ts',
]);
// Roots this branch adds inside files that already existed.
const ROOTS_IN_OLD_FILES = ['hs-back', 'hs-img', 'hs-plate', 'lt-crowd', 'lt-half-art', 'ms-sound', 'wr-art', 'wr-axb', 'wr-axname', 'wr-bar', 'wr-cv', 'wr-og', 'wr-out', 'wr-qn', 'wr-wdl', 'lt-pre-art', 'lt-frozen', 'lt-walkpage', 'cup-tro-art', 'cup-tro-img'];

// Classes built at runtime from a template string (so no stylesheet scan finds them). Kept by hand: add a prefix when a
// component builds one. `wr-${kind}` once collided with the old `.wr-axis`, which is why the recap now builds `wr-k-${kind}`.
const RUNTIME_BUILT = [
  ...['cover', 'end', 'axis', 'quiet'].map((k) => `wr-k-${k}`), // Wrapped.tsx
  ...['swoop', 'their', 'pitch'].map((w) => `swoop-${w}`), // Swoop.tsx
  ...['bronze', 'silver', 'gold', 'prism', 'icon', 'legend'].map((t) => `cp-t-${t}`), // Card.tsx
  ...['s1', 's1b', 's2', 's3', 's4', 's5', 's6'].map((s) => `cp-${s}`), // Walkout.tsx
];
const mine = new Set<string>([...ROOTS_IN_OLD_FILES, ...RUNTIME_BUILT]);
for (const f of NEW_FILES) for (const c of classesIn(readFileSync(`${DIR}/${f}`, 'utf8'))) if (!SHARED.has(c)) mine.add(c);

const git = (...a: string[]): string | null => {
  try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch { return null; }
};
const before = git('ls-tree', '--name-only', `${BASE}:${DIR}`);

describe('classes added on this branch are not defined before it', () => {
  it('the list of new classes was read', () => {
    for (const c of ['swoop', 'mx-goal', 'lt-walk', 'tl-lift', 'cf-back', 'hs-back']) expect(mine.has(c), c).toBe(true);
    expect(mine.has('sw'), 'the toggle switch owns .sw').toBe(false);
    expect(mine.has('gr'), 'the glow rings own .gr').toBe(false);
  });

  it('runtime-built class names never meet a rule from before the branch', () => {
    // The recap's old `wr-${cur.kind}` produced `wr-axis`, an existing rule. It must build the prefixed form instead.
    const src = readFileSync('src/screens/football/moments/Wrapped.tsx', 'utf8');
    expect(src).toContain('wr-k-${cur.kind}');
    expect(src).not.toContain('wr-${cur.kind}');
  });

  it('none is defined in the other, untouched stylesheets', () => {
    const touched = new Set([...NEW_FILES, 'football.css', 'look-tonight.css']);
    for (const f of readdirSync(DIR).filter((x) => x.endsWith('.css') && !touched.has(x))) {
      const have = classesIn(readFileSync(`${DIR}/${f}`, 'utf8'));
      for (const c of mine) expect(have.has(c), `.${c} is also defined in ${f}`).toBe(false);
    }
  });

  it('none was defined anywhere in the pre-branch tree (needs the base commit in history)', () => {
    if (before === null) return;
    const old = new Set<string>();
    for (const f of before.split('\n').filter((x) => x.endsWith('.css'))) for (const c of classesIn(git('show', `${BASE}:${DIR}/${f}`) ?? '')) old.add(c);
    expect(old.size).toBeGreaterThan(100);
    for (const c of mine) expect(old.has(c), `.${c} already existed before the branch`).toBe(false);
  });
});
