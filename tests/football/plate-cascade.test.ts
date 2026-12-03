// A plate or backdrop that is a direct child of a page with a `> :not(...)` rule (position: relative; z-index: 1) must
// out-rank that rule, or it loses `position` and (as a size container with absolute children) collapses to nothing.
// Markup tests cannot see this, so read the CSS and compare specificity.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = 'src/styles';
const rules: { sel: string; body: string }[] = [];
for (const f of readdirSync(DIR).filter((x) => x.endsWith('.css'))) {
  const text = readFileSync(`${DIR}/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of text.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) for (const sel of m[1].split(',')) rules.push({ sel: sel.trim(), body: m[2] });
}
/** (ids, classes+attrs+pseudo-classes, types); :not(x) counts as x. */
const un = (sel: string): string => sel.replace(/^:where\((.*)\)$/, '$1');
const spec = (sel: string): number => {
  if (sel.startsWith(':where(')) return 0; // :where() adds no specificity: any class rule wins
  const s = sel.replace(/:not\(([^)]*)\)/g, ' $1 ').replace(/::?[\w-]+(\([^)]*\))?/g, ' .p ');
  const c = (re: RegExp) => (s.match(re) ?? []).length;
  return c(/#[\w-]+/g) * 10000 + c(/\.[\w-]+|\[[^\]]*\]/g) * 100 + c(/(^|[\s>+~])[a-z][\w-]*/gi);
};
const nots = (sel: string) => [...sel.matchAll(/:not\(\.([\w-]+)\)/g)].map((m) => m[1]);

// Every plate class, and the pages (classes on the Aurora) it can sit directly under.
const PLATES = ['hs-back', 'cf-back', 'mp-back'];
const PAGES = ['fb-au', 'lt-goal', 'lt-ft', 'lt-pre', 'lt-frozen', 'lt-half-art', 'fb-takeover', 'wr-page'];

describe('plates keep their position against the page rules', () => {
  it('the CSS was read', () => {
    expect(rules.find((r) => un(r.sel) === '.fb-au > :not(.fb-field)')).toBeTruthy();
  });
  for (const cls of PLATES) {
    it(`.${cls}'s position rule out-ranks every "> :not(...)" rule that would catch it`, () => {
      // Direct-child plate rules that set position (a ::after on the plate is not the plate).
      const mine = rules.filter((r) => new RegExp(`(^|[\\s>])\\.${cls}(\\.${cls})?$`).test(r.sel) && /position\s*:\s*(fixed|absolute)/.test(r.body));
      expect(mine.length, `no position rule for .${cls}`).toBeGreaterThan(0);
      const rivals = rules.filter((r) => /^\.[\w-]+\s*>\s*:not\(/.test(un(r.sel)) && PAGES.includes(un(r.sel).match(/^\.([\w-]+)/)![1]) && !nots(r.sel).includes(cls) && /position\s*:/.test(r.body));
      for (const rival of rivals) {
        const parent = un(rival.sel).match(/^\.([\w-]+)/)![1];
        // The plate sits under .fb-au always; under the other parents only if they have their own rule for it.
        const own = mine.filter((m) => m.sel.includes(`.${parent} >`) || (parent === 'fb-au' && !/\.(lt-|fb-takeover)/.test(m.sel)));
        if (parent !== 'fb-au' && own.length === 0) continue;
        const best = Math.max(...(parent === 'fb-au' ? mine : own).map((m) => spec(m.sel)));
        expect(best, `${cls} vs ${rival.sel}`).toBeGreaterThan(spec(rival.sel));
      }
    });
  }
});

// The trophy lift (task 9) is absolute inside the cup-won page and the season-change page, and each has a
// "> :not(...)" rule that sets position. The lift's own rule must out-rank every one that does not exclude it.
describe('the trophy lift keeps its position against the page rules', () => {
  for (const page of ['cup-won', 'sc-page']) {
    it(`.tl-lift beats every "> :not(...)" rule on .${page}`, () => {
      const mine = rules.filter((r) => new RegExp(`^\\.${page}\\s*>\\s*\\.tl-lift`).test(r.sel) && /position\s*:\s*absolute/.test(r.body));
      expect(mine.length, `no position rule for .tl-lift on .${page}`).toBeGreaterThan(0);
      const rivals = rules.filter((r) => new RegExp(`^\\.${page}[\\w.-]*\\s*>\\s*:not\\(`).test(un(r.sel)) && !nots(r.sel).includes('tl-lift') && /position\s*:/.test(r.body));
      if (page === 'cup-won') expect(rivals.length).toBeGreaterThan(0);
      for (const rival of rivals) expect(Math.max(...mine.map((m) => spec(m.sel))), `tl-lift vs ${rival.sel}`).toBeGreaterThan(spec(rival.sel));
    });
  }
});

// The recap deck's backdrop (task 10) is the first child of .wr-page, which has its own "> :not(...)" rule.
describe('the recap deck backdrop keeps its position and sits under the words', () => {
  it('.wr-page > .mp-back out-ranks .wr-page > :not(.mp-back)-style rules, and the words sit above it', () => {
    const mine = rules.filter((r) => /^\.wr-page\s*>\s*\.mp-back/.test(r.sel) && /position\s*:\s*absolute/.test(r.body));
    expect(mine.length).toBeGreaterThan(0);
    const rivals = rules.filter((r) => /^\.wr-page\s*>\s*:not\(/.test(un(r.sel)) && /position\s*:/.test(r.body));
    expect(rivals.length).toBeGreaterThan(0);
    // Even if the rival did not exclude the backdrop, ours must still win.
    for (const rival of rivals) expect(Math.max(...mine.map((m) => spec(m.sel)))).toBeGreaterThan(spec(rival.sel.replace(/:not\(\.mp-back\)/, ':not(.x)')));
    expect(mine.map((m) => m.body).join(' ')).toMatch(/z-index\s*:\s*0/);
    expect(rivals.map((m) => m.body).join(' ')).toMatch(/z-index\s*:\s*1/);
  });
});

// The walk-out (.lt-walk) is a direct child of .fb-au and is position: fixed. The page rule must be wrapped in :where()
// (zero specificity) so this one, and any future plate, wins without a doubled selector.
describe('the page rule yields to any class rule', () => {
  it('.fb-au > :not(.fb-field) is wrapped in :where(', () => {
    const page = rules.find((r) => un(r.sel) === '.fb-au > :not(.fb-field)')!;
    expect(page.sel.startsWith(':where(')).toBe(true);
    expect(spec(page.sel)).toBe(0);
  });
  it('.lt-walk keeps position: fixed and out-ranks the page rule', () => {
    const mine = rules.filter((r) => r.sel === '.lt-walk' && /position\s*:\s*fixed/.test(r.body));
    expect(mine.length).toBeGreaterThan(0);
    const page = rules.find((r) => un(r.sel) === '.fb-au > :not(.fb-field)')!;
    expect(spec(mine[0].sel)).toBeGreaterThan(spec(page.sel));
  });
});

// The lift is an opening beat: its words are held back (opacity 0, delayed fade), and the lift, with the gold stamp in it,
// is above them while it plays, then drops under.
describe('the trophy lift opens the page', () => {
  const css = readFileSync('src/styles/trophy-lift.css', 'utf8');
  it('the held-back words fade in after the beat, expo-out', () => {
    expect(css).toMatch(/\.tl-hold\s*\{[^}]*tl-reveal \.6s cubic-bezier\(\.16, 1, \.3, 1\) 3\.3s both/);
    expect(css).toMatch(/@keyframes tl-reveal \{ from \{ opacity: 0; pointer-events: none; \}/);
  });
  it('the lift (and its stamp) sits above the words during the beat, then under', () => {
    expect(css).toMatch(/@keyframes tl-beat \{ 0%, 99\.9% \{ z-index: (\d+);[^}]*\} 100% \{ z-index: 0;/);
    const above = Number(css.match(/@keyframes tl-beat \{ 0%, 99\.9% \{ z-index: (\d+)/)![1]);
    expect(above).toBeGreaterThan(1); // the page's words are z-index 1
    expect(css).toMatch(/\.tl-stamp \{[^}]*z-index: 2/);
  });
  it('a tap skips: the skip class stops the beat and settles the lift', () => {
    expect(css).toMatch(/\.tl-lift\.tl-skip \{ animation: none; \}/);
  });
});

describe('the season-change stairs wait out the lift beat, only with a lift', () => {
  const css = readFileSync('src/styles/football.css', 'utf8');
  it('the stairs and crest are delayed by 3.3s only under .tl-on .tl-hold', () => {
    expect(css).toMatch(/\.sc-page\.tl-on \.tl-hold \.sc-stairs > i \{ animation-delay: calc\(3\.3s \+ var\(--k\) \* \.1s\) !important; \}/);
    expect(css).toMatch(/\.sc-page\.tl-on \.tl-hold \.sc-crest \{ animation-delay: calc\(3\.3s \+ \.7s\)/);
    expect(css.match(/animation-delay: calc\(3\.3s/g)!.length).toBe(2);
  });
});
describe('the half-time studio scrim is light and the voices have a shadow', () => {
  const t = readFileSync('src/styles/look-tonight.css', 'utf8');
  it('lighter scrim', () => {
    // Part 6: the studio stays clearly visible; only the top edge is shaded, and the words sit on their own sheet (.mx-sheet).
    expect(t).toContain('.hs-back:has(.hs-img)::after { content: ""; position: absolute; inset: 0; background: linear-gradient(#0b0a1873, transparent 22%)');
    expect(t).toMatch(/\.lt-half-art \.lt-voice span \{ text-shadow/);
  });
});
