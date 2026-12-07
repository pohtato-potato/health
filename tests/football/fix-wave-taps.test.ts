import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = ['fb-b12-world.css', 'fb-b12-people.css'].map((f) => readFileSync(`src/styles/${f}`, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
/** The declarations of the rules whose selector list holds exactly this selector, joined. */
const decl = (selector: string): string => {
  const hits = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === selector));
  if (!hits.length) throw new Error(`no rule for ${selector}`);
  return hits.map((m) => m[2]).join(';');
};
const px = (s: string, prop: string): number[] => (s.match(new RegExp(`${prop}:\s*([^;]+)`))![1].match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

describe('44 px tap areas on names, by padding and a matching negative margin', () => {
  it('who moved: the name grows to 44 px and its area stays inside its row', () => {
    const d = decl('.b12-mvr .b12-link');
    const [pad] = px(d, 'padding');
    expect(px(d, 'margin')[0]).toBe(-pad);
    expect(18.75 + 2 * pad).toBeGreaterThanOrEqual(44); // 15 px at 1.25
    expect(decl('.b12-mvr')).toMatch(/min-height:\s*44px/);
    expect(decl('.b12-moved-g')).toMatch(/gap:\s*6px/); // rows are apart: two areas never meet
  });
  it('award runners-up: 44 px, in a row that is itself 44 px with a gap', () => {
    const d = decl('.b12-aw-ru .b12-link');
    const [top, , bottom] = px(d, 'padding');
    const m = px(d, 'margin');
    expect([m[0], m[2]]).toEqual([-top, -bottom]);
    expect(19.2 + top + bottom).toBeGreaterThanOrEqual(44); // 16 px at normal
    expect(decl('.b12-aw-ru li')).toMatch(/min-height:\s*44px/);
    expect(decl('.b12-aw-ru')).toMatch(/gap:\s*6px/);
  });
  it('next match: two stacked names, each 44 px, with a "v" between that is tall enough for their areas to only touch', () => {
    const d = decl('.b12-vs-t .b12-link');
    const [pad] = px(d, 'padding');
    expect(px(d, 'margin')[0]).toBe(-pad);
    expect(20.4 + 2 * pad).toBeGreaterThanOrEqual(44); // 17 px at 1.2
    expect(px(decl('.b12-vs-t i'), 'height')[0]).toBeGreaterThanOrEqual(2 * pad);
    expect(decl('.b12-vs-t')).toMatch(/flex-direction:\s*column/);
  });
});
