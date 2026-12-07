import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import './helpers/windowStub';
import { clubById } from '../../src/football/data/load';
import { kitOf } from '../../src/football/look/colours';
import { OWN } from '../../src/football/store/season';
import { Arrive, BandKey, CrestPlate, NameSlab, ResultChip, Shirt } from '../../src/screens/football/b12/Parts';

const css = readFileSync('src/styles/fb-b12.css', 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

describe('CrestPlate', () => {
  it.each([30, 46, 58, 84] as const)('draws the crest on the night plate at %i px', (size) => {
    const out = html(<CrestPlate id="bar" size={size} />);
    expect(out).toContain(`b12-p${size}`);
    expect(out).toContain('crest-ground');
    expect(out).toMatch(/fb-(?:crest|kc)|fb-crest-pw/);
    expect(out).toContain(`width="${Math.round(size * 0.76)}"`);
  });
  it('carries the club colours, and takes Brabo under either id', () => {
    expect(html(<CrestPlate id="bar" size={46} />)).toContain(`--t:${kitOf('bar').t}`);
    expect(html(<CrestPlate id="brabo" size={46} />)).toContain('crest-ground');
    expect(html(<CrestPlate id={OWN} size={46} />)).toContain('--k:#ff8a1f');
  });
  it('an unknown club leaves an empty plate and does not throw', () => {
    const out = html(<CrestPlate id="nobody" size={30} />);
    expect(out).toContain('crest-ground');
    expect(out).not.toContain('<svg');
  });
  it('the club is real', () => expect(clubById('bar').colours.length).toBeGreaterThan(1));
});

describe('Shirt', () => {
  it('uses the kit and shows its number at 14 px or more', () => {
    const out = html(<Shirt id={OWN} num={7} size={40} />);
    expect(out).toContain('fill="#ff8a1f"');
    expect(out).toContain('stroke="#7b4fd6"');
    expect(out).toMatch(/font-size="14"[^>]*>7</);
    expect(out).toContain('fill="#000000"');
    expect(out).toContain('aria-hidden="true"');
  });
  it('keeps the number at 14 px on a bigger shirt, and drops it on one too small to carry it', () => {
    expect(html(<Shirt id={OWN} num={10} size={64} />)).toMatch(/font-size="8\.75"/);
    expect(html(<Shirt id={OWN} num={10} size={24} />)).not.toContain('<text');
    expect(html(<Shirt id={OWN} size={40} />)).not.toContain('<text');
  });
  it('a colour replaces the main colour', () => {
    const out = html(<Shirt id={OWN} num={4} size={40} colour="#7fb8ef" />);
    expect(out).toContain('fill="#7fb8ef"');
    expect(out).toContain('stroke="#0d0f20"');
  });
});

describe('ResultChip', () => {
  it.each([['W', 'Won', '#3fbf7f'], ['D', 'Drew', '#9aa0b4'], ['L', 'Lost', '#e5484d']] as const)('%s is the letter, labelled "%s", on %s', (r, word, colour) => {
    const out = html(<ResultChip r={r} />);
    expect(out).toContain(`aria-label="${word}"`);
    expect(out).toContain(`>${r}</span>`);
    expect(bare).toMatch(new RegExp(`\\.b12-res-${r.toLowerCase()}\\s*\\{\\s*background:\\s*${colour}`));
  });
  it('dark text on all three', () => {
    expect(bare).toMatch(/\.b12-res\s*\{[^}]*color:\s*#0d0f20/);
    expect(bare).not.toMatch(/\.b12-res-[wdl]\s*\{[^}]*\bcolor:/);
  });
});

describe('BandKey', () => {
  it('says each band in words, with its colour', () => {
    const m = html(<BandKey kind="mark" />);
    for (const w of ['9 and up', '7 to 9', '6 to 7', 'under 6']) expect(m).toContain(w);
    for (const c of ['#3fbf7f', '#9ed36a', '#f2c46d', '#e5484d']) expect(m).toContain(c);
    const r = html(<BandKey kind="rating" />);
    for (const w of ['82 and up', '78 to 81', 'under 78']) expect(r).toContain(w);
    expect(r).not.toContain('#e5484d');
  });
});

describe('NameSlab', () => {
  it('sits on the club colour with the text colour that reads on it', () => {
    const out = html(<NameSlab id="bar" first="Lamine" last="Yamal"><span>Barcelona</span></NameSlab>);
    expect(out).toContain(`--k:${kitOf('bar').k}`);
    expect(out).toContain(`--i:${kitOf('bar').i}`);
    expect(out).toContain('Lamine');
    expect(out).toContain('Yamal');
    expect(out).toContain('Barcelona');
  });
  it('first name and the line under it are optional', () => {
    const out = html(<NameSlab id="bar" last="Xavi" />);
    expect(out).toContain('Xavi');
    expect(out).not.toContain('b12-slab-m');
  });
});

describe('Arrive', () => {
  it('gives each child its own step, 60 ms apart, capped at the eighth', () => {
    const out = html(<Arrive>{Array.from({ length: 11 }, (_, i) => <p key={i}>c{i}</p>)}</Arrive>);
    const delays = [...out.matchAll(/animation-delay:(\d+)ms/g)].map((m) => Number(m[1]));
    expect(delays).toEqual([0, 60, 120, 180, 240, 300, 360, 420, 480, 480, 480]);
    expect(out).toContain('c10');
  });
  it('skips what is not there', () => {
    const out = html(<Arrive>{false}{null}<p>a</p>{undefined}<p>b</p></Arrive>);
    expect([...out.matchAll(/animation-delay:(\d+)ms/g)].map((m) => Number(m[1]))).toEqual([0, 60]);
  });
  it('css: 0.45 s, the easing, and no way to end hidden or to skip it', () => {
    expect(bare).toMatch(/\.b12-rise\s*\{[^}]*animation:\s*b12-rise 0\.45s cubic-bezier\(\.16, 1, \.3, 1\) backwards/);
    expect(bare).toMatch(/@keyframes b12-rise\s*\{\s*from\s*\{[^}]*translateY\(10px\)/);
    expect(bare).not.toMatch(/@keyframes b12-rise\s*\{[^@]*\bto\b/);
    expect(bare).not.toContain('prefers-reduced-motion');
  });
});

describe('fb-b12.css', () => {
  it('every class is b12- prefixed, apart from the plate it sharpens', () => {
    const classes = new Set([...bare.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((m) => m[1]).filter((c) => !/^\d/.test(c)));
    for (const c of classes) if (c !== 'crest-ground' && c !== 'fb-crest-pw') expect(c.startsWith('b12-'), c).toBe(true);
  });
  it('a rule on a figure sets the figure face, and nothing is under 14 px', () => {
    for (const sel of ['.b12-res', '.b12-shirt-n', '.b12-slab-n']) expect(bare).toMatch(new RegExp(`${sel.replace('.', '\\.')}\\s*\\{[^}]*font-family:\\s*var\\(--figure\\)`));
    for (const m of bare.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(14);
  });
  it('has the link rule', () => {
    expect(bare).toMatch(/\.b12-link\s*\{\s*color:\s*inherit;\s*text-decoration:\s*underline;\s*text-underline-offset:\s*3px;\s*text-decoration-thickness:\s*1px;\s*\}/);
  });
});
