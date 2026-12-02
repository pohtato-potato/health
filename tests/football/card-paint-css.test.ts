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

describe('cards-paint.css painting sizes', () => {
  it('the walkout pack img keeps its ratio: height auto beats the height attribute', () => {
    const r = mine.find((x) => /\.cp-wk-pack$/.test(x.sel))!;
    expect(r.body).toMatch(/height\s*:\s*auto/);
    expect(r.body).toMatch(/width\s*:\s*46%/);
  });
  it('the other walkout paintings fill their boxes', () => {
    for (const s of ['.cp-wk-cam .cp-wk-tun', '.cp-wk-back .painting', '.kk-pack.cp-wrapped .cp-wrap-img']) {
      const r = mine.find((x) => x.sel === s)!;
      expect(r.body, s).toMatch(/width\s*:\s*100%/);
      expect(r.body, s).toMatch(/height\s*:\s*100%/);
    }
  });
  it('the frame is a border-box background on .k6in, above the aura, and every tier supplies it', () => {
    const base = mine.find((r) => r.sel === '.k6.cp-paint .k6in')!;
    expect(base.body).toMatch(/border:\s*5px solid transparent/);
    expect(base.body).toMatch(/background:\s*var\(--cp-fr[^)]*\)\s*border-box/);
    for (const t of ['bronze', 'silver', 'gold', 'prism', 'icon', 'legend']) expect(mine.some((r) => r.sel === `.k6.cp-t-${t} .k6in` && /--cp-fr:/.test(r.body)), t).toBe(true);
    // the old frame-on-.k6 form (which the aura painted over) must not return
    expect(mine.some((r) => /^\.k6\.cp-t-\w+$/.test(r.sel) && /--fr:|background:\s*var\(--fr\)/.test(r.body))).toBe(false);
  });
  it('the old glass shards and the legend rim overlay are hidden on painted cards', () => {
    const hide = mine.filter((r) => /display\s*:\s*none/.test(r.body)).map((r) => r.sel);
    expect(hide).toContain('.k6.cp-paint .sh6');
    expect(hide).toContain('.k6.cp-paint.lgD::after');
  });
  it('the album title band keeps a 12px side gutter clear of the frame rule', () => {
    expect(mine.find((r) => r.sel === '.cp-alb .cp-nm')!.body).toMatch(/padding:[^;]*max\(4\.5cqw, 12px\)/);
  });
});
