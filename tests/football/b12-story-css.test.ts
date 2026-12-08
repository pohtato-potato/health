import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const FILES = ['src/styles/fb-b12-story.css', 'src/styles/fb-b12-desk.css'];
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');

describe.each(FILES)('%s', (file) => {
  const css = strip(readFileSync(file, 'utf8'));
  it('prefixes every class with b12-, apart from the kit classes it dresses', () => {
    const own = new Set<string>();
    for (const m of css.matchAll(/([^{}@;]+)\{/g)) for (const c of m[1].matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) own.add(c[1]);
    const stray = [...own].filter((c) => !c.startsWith('b12-') && !['painting', 'kb-select', 'sw'].includes(c));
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

describe('the second fixes', () => {
  const story = strip(readFileSync(FILES[0], 'utf8'));
  const desk = strip(readFileSync(FILES[1], 'utf8'));
  const esc = (t: string) => t.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
  const rule = (css: string, selector: string) => new RegExp('(?:^|\\})\\s*' + esc(selector) + '\\s*\\{([^}]*)\\}').exec(css)?.[1] ?? '';
  it('shows the dressing room clearly for 150 px before the first line: dimmed no more than 25% there, and fading out at its foot', () => {
    expect(rule(story, '.b12-rm-lines')).toMatch(/margin:\s*150px 0 0/);
    expect(rule(story, '.b12-rm-img.painting')).not.toMatch(/brightness/);
    const veil = rule(story, ".b12-rm::after");
    const strip150 = /linear-gradient\(180deg,\s*rgba\(8, 10, 14, ([\d.]+)\) 0,\s*rgba\(8, 10, 14, ([\d.]+)\) 150px/.exec(veil);
    expect(strip150).not.toBeNull();
    expect(Number(strip150?.[1])).toBeLessThanOrEqual(0.25);
    expect(Number(strip150?.[2])).toBeLessThanOrEqual(0.25);
    expect(rule(story, '.b12-rm')).toMatch(/--b12-rm-fade:\s*linear-gradient\(180deg,[^;]*transparent\)/);
    expect(rule(story, '.b12-rm-img.painting')).toMatch(/mask-image:\s*var\(--b12-rm-fade\)/);
  });
  it('sets the chapter number in sentence case, with no tracking', () => {
    expect(rule(story, '.b12-ch-head span')).not.toMatch(/uppercase|letter-spacing/);
  });
  it('keeps the talks link in its sentence, its tap area grown with padding and a negative margin', () => {
    const link = rule(desk, '.b12-tk-terms b a');
    expect(link).not.toMatch(/flex|min-height/);
    expect(link).toMatch(/padding:\s*11px/);
    expect(link).toMatch(/margin:\s*-11px/);
  });
  it('never breaks a mood label in the middle of a word', () => {
    expect(rule(desk, '.b12-mood-steps span')).not.toMatch(/overflow-wrap:\s*(anywhere|break-word)|word-break:\s*(break-all|break-word)/);
  });
});
