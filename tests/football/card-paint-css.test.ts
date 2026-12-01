// CSS-level guards for cards-paint.css, which markup tests cannot see.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = 'src/styles';
const read = (f: string) => readFileSync(`${DIR}/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rulesOf = (css: string) => [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].flatMap((m) => m[1].split(',').map((sel) => ({ sel: sel.trim(), body: m[2] })));
const spec = (sel: string): number => {
  if (sel.startsWith(':where(')) return 0;
  const s = sel.replace(/:not\(([^)]*)\)/g, ' $1 ').replace(/::?[\w-]+(\([^)]*\))?/g, ' .p ');
  const c = (re: RegExp) => (s.match(re) ?? []).length;
  return c(/#[\w-]+/g) * 10000 + c(/\.[\w-]+|\[[^\]]*\]/g) * 100 + c(/(^|[\s>+~])[a-z][\w-]*/gi);
};
const mine = rulesOf(read('cards-paint.css'));

describe('cards-paint.css', () => {
  it('any rule setting position on a "> :not(...)" child sits in :where()', () => {
    const risky = mine.filter((r) => />\s*:not\(/.test(r.sel) && /position\s*:/.test(r.body));
    expect(risky.length).toBeGreaterThan(0);
    for (const r of risky) expect(r.sel, r.sel).toMatch(/^:where\(/);
  });
  it('the dropped-number rose out-ranks the starter gold on both squad tiles', () => {
    const rose = mine.filter((r) => /cp-down/.test(r.sel) && /#ff5f7a/.test(r.body));
    const gold = rulesOf(readdirSync(DIR).filter((f) => f.endsWith('.css')).map(read).join('\n')).filter((r) => /^\.bd19-c\.xi b$|^\.ur19-r\.xi em$/.test(r.sel) && /#ffd36b/.test(r.body));
    expect(gold.length).toBe(2);
    const forBinder = Math.max(...rose.filter((r) => r.sel.includes('.bd19-c')).map((r) => spec(r.sel)));
    expect(forBinder, 'binder').toBeGreaterThan(spec('.bd19-c.xi b'));
  });
  it('the loan scene line keeps its gap under the name against .fbg-moment p', () => {
    const globe = rulesOf(read('football-globe.css')).find((r) => r.sel === '.fbg-moment p')!;
    const line = mine.find((r) => /cp-scene-line$/.test(r.sel) && /margin\s*:\s*8px/.test(r.body))!;
    expect(globe.body).toMatch(/margin/);
    expect(spec(line.sel)).toBeGreaterThan(spec(globe.sel));
  });
});
